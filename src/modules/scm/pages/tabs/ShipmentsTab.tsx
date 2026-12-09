import React, { useState } from 'react';
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Steps,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  ContainerOutlined,
  FileAddOutlined,
  PlusOutlined,
  SendOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import {
  createShipment,
  updateShipmentDhl,
  confirmOriginalsAtBank,
  advanceShipment,
  addDocumentToShipment,
} from '../../services';
import type { ImportOrder, Shipment } from '../../domain/types';
import { ContainerType, DocumentState, DocumentType, ShipmentStatus, TransportMode } from '../../domain/enums';
import { useScmDb } from '../../hooks/useScmDb';
import { useRole } from '../../hooks/useRole';
import { formatDate } from '../../utils/dates';
import { money } from '../../utils/format';
import { daysBetween, remainingForLine, shipmentValueUSD, containerTotals, depositETB } from '../../domain/derived';
import { nextShipmentStatuses } from '../../domain/shipmentMachine';
import StatusTag from '../../components/StatusTag';
import { DOC_LABELS } from '../../components/DocumentChecklist';
import { Role } from '../../domain/enums';
import { C } from '../../theme/tokens';
import EmptyState from '../../components/EmptyState';

interface Props { order: ImportOrder; onRefresh: () => void; }

const SHIPMENT_STAGE_LABELS: Partial<Record<ShipmentStatus, string>> = {
  [ShipmentStatus.AwaitingDraftDocs]: 'Awaiting draft docs',
  [ShipmentStatus.DraftDocsUnderReview]: 'Draft docs review',
  [ShipmentStatus.DocsFinalized]: 'Docs finalized',
  [ShipmentStatus.OriginalsInTransit]: 'Originals in transit',
  [ShipmentStatus.OriginalsAtBank]: 'At bank',
  [ShipmentStatus.VerificationPending]: 'Verification',
  [ShipmentStatus.VerificationApproved]: 'Approved',
  [ShipmentStatus.Settled]: 'Settled',
};

const PIPELINE_STEPS = [
  ShipmentStatus.AwaitingDraftDocs,
  ShipmentStatus.DraftDocsUnderReview,
  ShipmentStatus.DocsFinalized,
  ShipmentStatus.OriginalsInTransit,
  ShipmentStatus.OriginalsAtBank,
  ShipmentStatus.VerificationPending,
  ShipmentStatus.VerificationApproved,
  ShipmentStatus.Settled,
];

const ShipmentsTab: React.FC<Props> = ({ order, onRefresh }) => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const navigate = useNavigate();
  const today = db.demoToday;

  const [createOpen, setCreateOpen] = useState(false);
  const [docModal, setDocModal] = useState<string | null>(null); // shipmentId
  const [dhlModal, setDhlModal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [createForm] = Form.useForm();
  const [dhlForm] = Form.useForm();
  const [docForm] = Form.useForm();

  const shipments: Shipment[] = order.shipmentIds
    .map((id) => db.shipments[id])
    .filter((s): s is Shipment => !!s);

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); onRefresh(); }
    else message.error(res.message);
  };

  const isOps = role === Role.OperationsManager;

  // Latest shipment date warning
  const latestShipmentDate = order.proforma.latestShipmentDate;
  const daysToLatest = latestShipmentDate ? daysBetween(today, latestShipmentDate) : null;
  const latestShipmentAlert = daysToLatest !== null && daysToLatest <= 14;

  // Remaining by line
  const remainingRows = order.proforma.lines.map((l) => ({
    ...l,
    remaining: remainingForLine(db, order, l),
    shipped: l.qty - remainingForLine(db, order, l),
  }));

  // Create shipment form state
  interface LineEntry { key: string; proformaLineId: string; qty: number; unitPriceUSD: number; }
  const [lines, setLines] = useState<LineEntry[]>([]);
  interface ContainerEntry { key: string; type: ContainerType; containerNo: string; sealNo: string; cartons: number; netKg: number; grossKg: number; cbm: number; }
  const [containers, setContainers] = useState<ContainerEntry[]>([]);

  const addLine = () => setLines(p => [...p, { key: Date.now().toString(), proformaLineId: '', qty: 1, unitPriceUSD: 0 }]);
  const updateLine = (key: string, f: keyof LineEntry, v: string | number) => setLines(p => p.map(l => l.key === key ? { ...l, [f]: v } : l));
  const addContainer = () => setContainers(p => [...p, { key: Date.now().toString(), type: ContainerType.FT40HC, containerNo: '', sealNo: '', cartons: 0, netKg: 0, grossKg: 0, cbm: 0 }]);
  const updateContainer = (key: string, f: keyof ContainerEntry, v: string | number) => setContainers(p => p.map(c => c.key === key ? { ...c, [f]: v } : c));

  const handleCreate = async () => {
    if (lines.length === 0) { message.warning('Add at least one shipment line.'); return; }
    const vals = await createForm.validateFields();
    setSaving(true);
    const res = await createShipment(order.id, {
      invoiceNo: vals.invoiceNo as string,
      lines: lines.map(l => ({ proformaLineId: l.proformaLineId, qty: l.qty, unitPriceUSD: l.unitPriceUSD })),
      containers: containers.map(c => ({ type: c.type, containerNo: c.containerNo, sealNo: c.sealNo || undefined, cartons: c.cartons, netKg: c.netKg, grossKg: c.grossKg, cbm: c.cbm })),
      dates: { loaded: vals.loaded as string | undefined, etaPort: vals.etaPort as string | undefined },
    }, roleLabel);
    setSaving(false);
    if (res.ok) { message.success(res.message); setCreateOpen(false); setLines([]); setContainers([]); createForm.resetFields(); onRefresh(); }
    else message.error(res.message);
  };

  // Required docs by transport mode
  const requiredDocTypes = (sh: Shipment): DocumentType[] => {
    const docs: DocumentType[] = [DocumentType.CommercialInvoice, DocumentType.PackingList, DocumentType.CertificateOfOrigin];
    if (order.proforma.transportMode === TransportMode.Sea) docs.push(DocumentType.BillOfLading);
    else if (order.proforma.transportMode === TransportMode.Air) docs.push(DocumentType.AirWaybill);
    else docs.push(DocumentType.TruckWaybill);
    // COC for lines where product requires it
    const needsCoc = sh.lines.some(l => {
      const proformaLine = order.proforma.lines.find(pl => pl.id === l.proformaLineId);
      return proformaLine ? db.products[proformaLine.productId]?.cocRequired : false;
    });
    if (needsCoc) docs.push(DocumentType.COC);
    return docs;
  };

  return (
    <div>
      {latestShipmentAlert && latestShipmentDate && (
        <Alert
          type={daysToLatest !== null && daysToLatest < 0 ? 'error' : 'warning'}
          showIcon
          icon={<WarningOutlined />}
          style={{ marginBottom: 12 }}
          message={
            daysToLatest !== null && daysToLatest < 0
              ? `Latest shipment date ${formatDate(latestShipmentDate)} has passed.`
              : `Latest shipment date ${formatDate(latestShipmentDate)} is in ${daysToLatest} day(s).`
          }
        />
      )}

      {/* Summary bar */}
      <Descriptions bordered size="small" column={4} style={{ marginBottom: 12 }}>
        <Descriptions.Item label="Shipments">{shipments.length}</Descriptions.Item>
        <Descriptions.Item label="Shipped value">{money(shipments.reduce((s, sh) => s + shipmentValueUSD(sh), 0))}</Descriptions.Item>
        <Descriptions.Item label="Remaining (USD)">
          <span style={{ color: C.primary }}>{money(remainingRows.reduce((s, r) => s + r.remaining * r.unitPriceUSD, 0))}</span>
        </Descriptions.Item>
        <Descriptions.Item label="Latest ship date">
          {latestShipmentDate ? formatDate(latestShipmentDate) : '—'}
          {isOps && <Button size="small" type="primary" icon={<PlusOutlined />} style={{ marginLeft: 8 }} onClick={() => setCreateOpen(true)}>New shipment</Button>}
        </Descriptions.Item>
      </Descriptions>

      {/* Remaining qty table */}
      <Card size="small" title="Proforma line balances" style={{ marginBottom: 16 }}>
        <Table size="small" pagination={false} dataSource={remainingRows} rowKey="id"
          columns={[
            { title: 'Line', dataIndex: 'lineNo', width: 50 },
            { title: 'Description', dataIndex: 'description', ellipsis: true },
            { title: 'Proforma qty', dataIndex: 'qty', align: 'right' as const },
            { title: 'Shipped', dataIndex: 'shipped', align: 'right' as const },
            { title: 'Remaining', dataIndex: 'remaining', align: 'right' as const,
              render: (v: number) => <span style={{ fontWeight: v > 0 ? 600 : undefined, color: v > 0 ? C.primary : C.muted }}>{v}</span> },
            { title: 'Unit USD', render: (_: unknown, r) => money(r.unitPriceUSD), align: 'right' as const },
            { title: 'Remaining USD', render: (_: unknown, r) => money(r.remaining * r.unitPriceUSD), align: 'right' as const },
          ]}
        />
      </Card>

      {/* Each shipment card */}
      {shipments.map((sh) => {
        const reqDocs = requiredDocTypes(sh);
        const presentDocTypes = new Set(sh.docs.map(d => d.type));
        const missingDocs = reqDocs.filter(t => !presentDocTypes.has(t));
        const totals = containerTotals(sh.containers);
        const deposit = depositETB(sh.containers);
        const nextStatuses = nextShipmentStatuses(sh.status);
        const isPartial = sh.lines.some(l => {
          const pLine = order.proforma.lines.find(pl => pl.id === l.proformaLineId);
          return pLine && l.qty < pLine.qty;
        });
        const stepIdx = PIPELINE_STEPS.indexOf(sh.status);

        return (
          <Card
            key={sh.id}
            size="small"
            style={{ marginBottom: 16 }}
            title={
              <Space>
                <ContainerOutlined />
                <Typography.Text strong>{sh.invoiceNo}</Typography.Text>
                <StatusTag status={sh.status} />
                {isPartial && <Tag color="blue">Partial shipment</Tag>}
              </Space>
            }
            extra={
              <Space>
                <Button size="small" type="primary"
                  onClick={() => navigate(`/scm/orders/${order.id}/verification/${sh.id}`)}>
                  Document Verification
                </Button>
              </Space>
            }
          >
            {/* Pipeline steps */}
            <Steps
              size="small"
              current={stepIdx >= 0 ? stepIdx : 0}
              style={{ marginBottom: 12 }}
              items={PIPELINE_STEPS.map((s, i) => ({
                title: SHIPMENT_STAGE_LABELS[s] ?? s,
                status: i < stepIdx ? 'finish' : i === stepIdx ? 'process' : 'wait',
              }))}
            />

            <Row gutter={12}>
              <Col span={12}>
                <Descriptions bordered size="small" column={2} style={{ marginBottom: 8 }}>
                  <Descriptions.Item label="Loaded">{formatDate(sh.dates.loaded)}</Descriptions.Item>
                  <Descriptions.Item label="ETA port">{formatDate(sh.dates.etaPort)}</Descriptions.Item>
                  <Descriptions.Item label="DHL tracking">
                    {sh.dhlTrackingNo ?? <Tag color="orange">Not set</Tag>}
                  </Descriptions.Item>
                  <Descriptions.Item label="Originals at bank">
                    {sh.originalsAtBank?.confirmed
                      ? <><CheckCircleOutlined style={{ color: C.success }} /> {formatDate(sh.originalsAtBank.date)}</>
                      : <Tag>Pending</Tag>}
                  </Descriptions.Item>
                  <Descriptions.Item label="Containers">{sh.containers.length}</Descriptions.Item>
                  <Descriptions.Item label="Deposit (ETB)">{deposit > 0 ? money(deposit, 'ETB') : '—'}</Descriptions.Item>
                  <Descriptions.Item label="Net / Gross">{totals.netKg.toLocaleString()} / {totals.grossKg.toLocaleString()} kg</Descriptions.Item>
                  <Descriptions.Item label="CBM">{totals.cbm}</Descriptions.Item>
                </Descriptions>

                {/* Container table */}
                {sh.containers.length > 0 && (
                  <Table size="small" pagination={false} dataSource={sh.containers} rowKey="id"
                    style={{ marginBottom: 8 }}
                    columns={[
                      { title: 'Container No.', dataIndex: 'containerNo', render: (v: string) => <Typography.Text code>{v}</Typography.Text> },
                      { title: 'Seal', dataIndex: 'sealNo', render: (v?: string) => v ?? '—' },
                      { title: 'Type', dataIndex: 'type' },
                      { title: 'Cartons', dataIndex: 'cartons', align: 'right' as const },
                    ]}
                  />
                )}
              </Col>
              <Col span={12}>
                {/* Documents */}
                <Card size="small" title="Documents"
                  extra={isOps && <Button size="small" icon={<FileAddOutlined />} onClick={() => { setDocModal(sh.id); docForm.resetFields(); }}>Attach</Button>}
                >
                  <Table size="small" pagination={false}
                    dataSource={[...reqDocs.map(t => ({ key: t, type: t, present: presentDocTypes.has(t), doc: sh.docs.find(d => d.type === t) }))]}
                    columns={[
                      { title: 'Document', dataIndex: 'type', render: (t: DocumentType) => DOC_LABELS[t] ?? t },
                      { title: 'Status', render: (_: unknown, r) => r.doc
                        ? <Tag color={r.doc.state === DocumentState.Final ? 'success' : 'warning'}>{r.doc.state}</Tag>
                        : <Tag color="default">Not attached</Tag> },
                      { title: 'Ref', render: (_: unknown, r) => r.doc
                        ? <Tooltip title={`${r.doc.fileChip.name} (${r.doc.fileChip.sizeKb} KB)`}><a>{r.doc.refNo}</a></Tooltip>
                        : '—' },
                    ]}
                  />
                  {missingDocs.length > 0 && (
                    <Alert type="warning" showIcon style={{ marginTop: 8 }}
                      message={`${missingDocs.length} required document(s) not yet attached.`} />
                  )}
                </Card>

                {/* Open discrepancies */}
                {sh.discrepancies.length > 0 && (
                  <Card size="small" title="Discrepancies" style={{ marginTop: 8 }}>
                    {sh.discrepancies.map(d => (
                      <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <StatusTag status={d.severity} />
                        <StatusTag status={d.status} />
                        <Typography.Text style={{ fontSize: 12 }}>{d.field}: {d.code}</Typography.Text>
                      </div>
                    ))}
                  </Card>
                )}
              </Col>
            </Row>

            {/* Actions */}
            <div style={{ marginTop: 12 }}>
              <Space wrap>
                {/* DHL tracking */}
                {sh.status === ShipmentStatus.DocsFinalized && isOps && (
                  <Button size="small" icon={<SendOutlined />} onClick={() => { setDhlModal(sh.id); dhlForm.resetFields(); }}>
                    Record DHL tracking
                  </Button>
                )}
                {/* Confirm originals at bank */}
                {sh.status === ShipmentStatus.OriginalsInTransit && isOps && (
                  <Button size="small" icon={<CheckCircleOutlined />}
                    onClick={() => run(() => confirmOriginalsAtBank(sh.id, today, roleLabel))}>
                    Confirm originals at bank
                  </Button>
                )}
                {/* Generic advance buttons for other steps */}
                {nextStatuses
                  .filter(s => s !== ShipmentStatus.OriginalsInTransit && s !== ShipmentStatus.OriginalsAtBank)
                  .map(next => (
                    <Button key={next} size="small"
                      onClick={() => run(() => advanceShipment(sh.id, next, roleLabel))}>
                      → {next}
                    </Button>
                  ))}
              </Space>
            </div>
          </Card>
        );
      })}

      {shipments.length === 0 && (
        <Card><EmptyState description="No shipments yet. Create the first shipment once the permit has been sent to the supplier." /></Card>
      )}

      {/* Create Shipment Drawer */}
      <Drawer
        title="New Shipment"
        open={createOpen}
        onClose={() => { setCreateOpen(false); setLines([]); setContainers([]); }}
        width={720}
        footer={
          <Space>
            <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="primary" loading={saving} onClick={handleCreate}>Create shipment</Button>
          </Space>
        }
      >
        <Form form={createForm} layout="vertical">
          <Form.Item name="invoiceNo" label="Shipment invoice No." rules={[{ required: true }]}
            extra="Own number (e.g. NLKM061026B). Will reference the proforma number.">
            <Input placeholder="e.g. NLKM061026B" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="loaded" label="Loaded date"><Input type="date" /></Form.Item></Col>
            <Col span={12}><Form.Item name="etaPort" label="ETA port"><Input type="date" /></Form.Item></Col>
          </Row>

          <Typography.Title level={5} style={{ marginBottom: 8 }}>Shipment lines</Typography.Title>
          <Table size="small" pagination={false} dataSource={lines} rowKey="key"
            footer={() => <Button size="small" icon={<PlusOutlined />} onClick={addLine}>Add line</Button>}
            columns={[
              { title: 'Proforma line', dataIndex: 'proformaLineId', render: (v: string, r) => (
                <Select size="small" value={v || undefined} style={{ width: 220 }} placeholder="Select line…"
                  onChange={(id) => {
                    const pl = order.proforma.lines.find(l => l.id === id);
                    if (pl) { updateLine(r.key, 'proformaLineId', id); updateLine(r.key, 'unitPriceUSD', pl.unitPriceUSD); }
                  }}
                  options={order.proforma.lines.map(l => {
                    const rem = remainingForLine(db, order, l);
                    return { value: l.id, label: `Line ${l.lineNo}: ${l.description.slice(0, 30)} (rem. ${rem})`, disabled: rem <= 0 };
                  })} />
              )},
              { title: 'Qty', dataIndex: 'qty', width: 90, render: (v: number, r) => {
                const pl = order.proforma.lines.find(l => l.id === r.proformaLineId);
                const rem = pl ? remainingForLine(db, order, pl) : undefined;
                const over = rem !== undefined && v > rem;
                return (
                  <Tooltip title={over ? `Exceeds remaining balance of ${rem} (WF 5 exception — allowed but flagged)` : undefined}>
                    <InputNumber size="small" value={v} min={1} style={{ width: 80, borderColor: over ? C.warn : undefined }}
                      onChange={(n) => updateLine(r.key, 'qty', n ?? 1)} />
                  </Tooltip>
                );
              }},
              { title: 'Unit USD', dataIndex: 'unitPriceUSD', width: 100, render: (v: number, r) =>
                <InputNumber size="small" value={v} min={0} precision={4} style={{ width: 90 }}
                  onChange={(n) => updateLine(r.key, 'unitPriceUSD', n ?? 0)} /> },
              { title: 'Amount', render: (_: unknown, r) => money(r.qty * r.unitPriceUSD), align: 'right' as const },
              { title: '', width: 32, render: (_: unknown, r) => <Button size="small" danger onClick={() => setLines(p => p.filter(l => l.key !== r.key))}>✕</Button> },
            ]}
          />

          <Typography.Title level={5} style={{ margin: '16px 0 8px' }}>Containers</Typography.Title>
          <Table size="small" pagination={false} dataSource={containers} rowKey="key"
            footer={() => <Button size="small" icon={<PlusOutlined />} onClick={addContainer}>Add container</Button>}
            columns={[
              { title: 'Type', dataIndex: 'type', render: (v: ContainerType, r) =>
                <Select size="small" value={v} options={Object.values(ContainerType).map(t => ({ value: t, label: t }))} style={{ width: 80 }}
                  onChange={(t) => updateContainer(r.key, 'type', t)} /> },
              { title: 'Container No.', dataIndex: 'containerNo', render: (v: string, r) =>
                <Input size="small" value={v} style={{ width: 130 }} onChange={(e) => updateContainer(r.key, 'containerNo', e.target.value)} /> },
              { title: 'Seal No.', dataIndex: 'sealNo', render: (v: string, r) =>
                <Input size="small" value={v} style={{ width: 100 }} onChange={(e) => updateContainer(r.key, 'sealNo', e.target.value)} /> },
              { title: 'Cartons', dataIndex: 'cartons', render: (v: number, r) =>
                <InputNumber size="small" value={v} min={0} style={{ width: 70 }} onChange={(n) => updateContainer(r.key, 'cartons', n ?? 0)} /> },
              { title: 'Net kg', dataIndex: 'netKg', render: (v: number, r) =>
                <InputNumber size="small" value={v} min={0} precision={2} style={{ width: 80 }} onChange={(n) => updateContainer(r.key, 'netKg', n ?? 0)} /> },
              { title: 'CBM', dataIndex: 'cbm', render: (v: number, r) =>
                <InputNumber size="small" value={v} min={0} precision={2} style={{ width: 70 }} onChange={(n) => updateContainer(r.key, 'cbm', n ?? 0)} /> },
              { title: '', width: 32, render: (_: unknown, r) => <Button size="small" danger onClick={() => setContainers(p => p.filter(c => c.key !== r.key))}>✕</Button> },
            ]}
          />
        </Form>
      </Drawer>

      {/* DHL tracking modal */}
      <Modal title="Record DHL tracking number" open={!!dhlModal} onCancel={() => setDhlModal(null)}
        footer={[
          <Button key="c" onClick={() => setDhlModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await dhlForm.validateFields();
            await run(() => updateShipmentDhl(dhlModal!, vals.dhlNo as string, roleLabel));
            setDhlModal(null);
          }}>Save</Button>,
        ]}>
        <Form form={dhlForm} layout="vertical">
          <Form.Item name="dhlNo" label="DHL tracking number" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>

      {/* Attach document modal */}
      <Modal title="Attach document" open={!!docModal} onCancel={() => setDocModal(null)}
        footer={[
          <Button key="c" onClick={() => setDocModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await docForm.validateFields();
            await run(() => addDocumentToShipment(docModal!, {
              type: vals.type as DocumentType,
              refNo: vals.refNo as string,
              date: vals.date as string,
              state: vals.state as DocumentState,
              fileChip: { name: (vals.fileName as string) || `${vals.type}.pdf`, sizeKb: 200 },
            }, roleLabel));
            setDocModal(null);
          }}>Attach</Button>,
        ]}>
        <Form form={docForm} layout="vertical">
          <Form.Item name="type" label="Document type" rules={[{ required: true }]}>
            <Select options={Object.values(DocumentType).map(t => ({ value: t, label: DOC_LABELS[t] ?? t }))} />
          </Form.Item>
          <Form.Item name="refNo" label="Reference / document number" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="date" label="Document date" rules={[{ required: true }]}><Input type="date" /></Form.Item>
          <Form.Item name="state" label="Status" initialValue={DocumentState.Draft}>
            <Select options={Object.values(DocumentState).map(s => ({ value: s, label: s }))} />
          </Form.Item>
          <Form.Item name="fileName" label="File name (simulated)"><Input placeholder="e.g. ci.pdf" /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ShipmentsTab;
