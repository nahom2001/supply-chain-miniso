/**
 * Receiving (GRN) page — [Proposed], Section 10.
 * Opens for shipments at "Delivered to Warehouse".
 */
import React, { useEffect, useState } from 'react';
import {
  Alert,
  App as AntApp,
  Badge,
  Button,
  Card,
  Checkbox,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { CheckCircleOutlined, InboxOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { createGrn, listGrns, type GrnLineInput } from '../services/inventory';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import { formatDate } from '../utils/dates';
import { Role, ShipmentStatus } from '../domain/enums';
import PageHeader from '../components/PageHeader';
import EmptyState from '../components/EmptyState';

const ReceivingPage: React.FC = () => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const [saving, setSaving] = useState<string | null>(null);
  const [openGrnFor, setOpenGrnFor] = useState<string | null>(null); // shipmentId
  const [grnLines, setGrnLines] = useState<GrnLineInput[]>([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [receivedBy, setReceivedBy] = useState('Warehouse responsible person');
  const [grnHistory, setGrnHistory] = useState<Awaited<ReturnType<typeof listGrns>>>([]);

  useEffect(() => { void listGrns().then(setGrnHistory); }, [db]);

  const isWarehouse = role === Role.Warehouse;

  // Shipments ready for receiving
  const readyShipments = Object.values(db.shipments)
    .filter(s => s.status === ShipmentStatus.DeliveredToWarehouse)
    .map(s => {
      const order = db.orders[s.orderId];
      return { shipment: s, order };
    });

  const initGrn = (shipmentId: string) => {
    const shipment = db.shipments[shipmentId];
    const order = shipment ? db.orders[shipment.orderId] : undefined;
    if (!shipment || !order) return;
    const lines: GrnLineInput[] = shipment.lines.map(l => {
      const proformaLine = order.proforma.lines.find(pl => pl.id === l.proformaLineId);
      const product = proformaLine ? db.products[proformaLine.productId] : undefined;
      const needsCocHold = (product?.cocRequired ?? false);
      return {
        proformaLineId: l.proformaLineId,
        productId: proformaLine?.productId ?? '',
        expected: l.qty,
        received: l.qty,
        damaged: 0,
        held: needsCocHold,
        holdReason: needsCocHold ? 'Awaiting COC and Import Release Permit (WF 8)' : undefined,
      };
    });
    setGrnLines(lines);
    setOpenGrnFor(shipmentId);
    setWarehouseId(Object.keys(db.warehouses)[0] ?? '');
  };

  const submitGrn = async () => {
    if (!openGrnFor) return;
    const shipment = db.shipments[openGrnFor];
    const orderId = shipment?.orderId ?? '';
    setSaving(openGrnFor);
    const res = await createGrn(orderId, openGrnFor, warehouseId, grnLines, receivedBy, undefined, roleLabel);
    setSaving(null);
    if (res.ok) { message.success(res.message); setOpenGrnFor(null); }
    else message.error(res.message);
  };

  const updateLine = (idx: number, field: keyof GrnLineInput, value: number | boolean | string) => {
    setGrnLines(prev => prev.map((l, i) => i === idx ? { ...l, [field]: value } : l));
  };

  return (
    <div>
      <PageHeader
        icon={<InboxOutlined />}
        title="Receiving (GRN)"
        description="Create GRNs for shipments delivered to warehouse. [Proposed]"
        stats={[
          { label: 'Ready to receive', value: readyShipments.length },
          { label: 'GRN history', value: grnHistory.length },
        ]}
      />

      {/* Ready to receive */}
      <Card size="small" title={`Shipments at "Delivered to Warehouse" (${readyShipments.length})`} style={{ marginBottom: 16 }}>
        {readyShipments.length === 0 ? (
          <Typography.Text type="secondary">No shipments currently at "Delivered to Warehouse".</Typography.Text>
        ) : (
          <Table size="small" pagination={false} rowKey={r => r.shipment.id}
            dataSource={readyShipments}
            columns={[
              { title: 'Shipment', render: (_: unknown, r) => <Link to={`/scm/orders/${r.order?.id}`}>{r.shipment.invoiceNo}</Link> },
              { title: 'Order', render: (_: unknown, r) => r.order?.reference ?? '—' },
              { title: 'Lines', render: (_: unknown, r) => r.shipment.lines.length },
              { title: 'Containers', render: (_: unknown, r) => r.shipment.containers.length },
              { title: 'Delivery note', render: (_: unknown, r) => {
                const customs = r.order?.customsId ? db.customs[r.order.customsId] : undefined;
                return customs?.deliveryNote ? <Tag color="green">Signed {formatDate(customs.deliveryNote.date)}</Tag> : <Tag color="orange">Not signed</Tag>;
              }},
              { title: 'Action', render: (_: unknown, r) => (
                <Tooltip title={!isWarehouse ? 'Only the Warehouse role can create GRNs' : ''}>
                  <Button size="small" type="primary" disabled={!isWarehouse}
                    loading={saving === r.shipment.id}
                    onClick={() => initGrn(r.shipment.id)}>
                    Create GRN
                  </Button>
                </Tooltip>
              )},
            ]}
          />
        )}
      </Card>

      {/* GRN form */}
      {openGrnFor && (() => {
        const shipment = db.shipments[openGrnFor];
        const order = shipment ? db.orders[shipment.orderId] : undefined;
        const customs = order?.customsId ? db.customs[order.customsId] : undefined;
        const cocRecorded = !!(customs?.coc?.cocDocRef && customs.coc.importReleasePermitRef);
        return (
          <Card size="small" title={`New GRN — Shipment ${shipment?.invoiceNo}`} style={{ marginBottom: 16 }}
            extra={<Button size="small" onClick={() => setOpenGrnFor(null)}>Cancel</Button>}>
            <Row gutter={16} style={{ marginBottom: 12 }}>
              <Col span={8}>
                <Form.Item label="Warehouse" required>
                  <Select value={warehouseId} onChange={setWarehouseId}
                    options={Object.values(db.warehouses).map(w => ({ value: w.id, label: w.name }))} />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item label="Received by">
                  <Input value={receivedBy} onChange={e => setReceivedBy(e.target.value)} />
                </Form.Item>
              </Col>
              {/* PM Manual: Prepared By = currently logged-in user (read-only) */}
              <Col span={8}>
                <Form.Item label="Prepared by (current user)">
                  <Input value={roleLabel} disabled style={{ background: '#F5F7FC' }} />
                </Form.Item>
              </Col>
            </Row>
            {!cocRecorded && grnLines.some(l => l.held) && (
              <Alert type="warning" showIcon style={{ marginBottom: 8 }}
                message="COC-required lines are pre-marked as Held (awaiting COC and Import Release Permit, WF 8). Release them once IRP is recorded." />
            )}
            <Table size="small" pagination={false} dataSource={grnLines} rowKey="proformaLineId"
              columns={[
                { title: 'Product', dataIndex: 'productId', render: (v: string) => db.products[v]?.description ?? v },
                { title: 'Expected', dataIndex: 'expected', align: 'right' as const },
                { title: 'Received', dataIndex: 'received', render: (v: number, _r, idx) => (
                  <InputNumber size="small" value={v} min={0} max={grnLines[idx]!.expected * 2}
                    style={{ width: 80, borderColor: v < grnLines[idx]!.expected ? '#faad14' : v > grnLines[idx]!.expected ? '#1d4ed8' : undefined }}
                    onChange={n => updateLine(idx, 'received', n ?? 0)} />
                )},
                { title: 'Damaged', dataIndex: 'damaged', render: (v: number, _r, idx) => (
                  <InputNumber size="small" value={v} min={0} max={grnLines[idx]?.received}
                    style={{ width: 80 }} onChange={n => updateLine(idx, 'damaged', n ?? 0)} />
                )},
                { title: 'Held', dataIndex: 'held', render: (v: boolean, _r, idx) => (
                  <Checkbox checked={v} onChange={e => updateLine(idx, 'held', e.target.checked)}>
                    {grnLines[idx]?.holdReason && <Tag style={{ fontSize: 10 }}>{grnLines[idx]!.holdReason}</Tag>}
                  </Checkbox>
                )},
                { title: 'Variance', render: (_: unknown, r) => {
                  const diff = r.received - r.expected;
                  if (diff === 0) return <Tag color="success">Exact</Tag>;
                  if (diff < 0) return <Tag color="warning">{diff} short</Tag>;
                  return <Tag color="processing">+{diff} over</Tag>;
                }},
              ]}
            />
            <div style={{ marginTop: 12, textAlign: 'right' }}>
              <Button type="primary" icon={<CheckCircleOutlined />} loading={!!saving} onClick={submitGrn}>
                Confirm receipt &amp; create GRN
              </Button>
            </div>
          </Card>
        );
      })()}

      {/* GRN history */}
      <Card size="small" title="GRN history">
        {grnHistory.length === 0 ? (
          <EmptyState description="No GRNs recorded yet." />
        ) : (
          <Table size="small" pagination={{ pageSize: 10 }} rowKey="id" dataSource={grnHistory}
            columns={[
              { title: 'GRN ref', dataIndex: 'id' },
              { title: 'Shipment', dataIndex: 'shipmentId', render: (v: string) => db.shipments[v]?.invoiceNo ?? v },
              { title: 'Warehouse', dataIndex: 'warehouseId', render: (v: string) => db.warehouses[v]?.name ?? v },
              { title: 'Date', dataIndex: 'date', render: (v: string) => formatDate(v) },
              { title: 'Lines', render: (_: unknown, r) => r.lines.length },
              { title: 'Total received', render: (_: unknown, r) => r.lines.reduce((s: number, l: { qty: number }) => s + l.qty, 0) },
              { title: 'Damaged', render: (_: unknown, r) => r.lines.reduce((s: number, l: { damaged: number }) => s + l.damaged, 0) },
              { title: 'Held', render: (_: unknown, r) => r.lines.filter((l: { held: boolean }) => l.held).length > 0 ? <Badge status="warning" text="Yes" /> : '—' },
              { title: 'Received by', dataIndex: 'receivedBy' },
            ]}
          />
        )}
      </Card>
    </div>
  );
};

export default ReceivingPage;
