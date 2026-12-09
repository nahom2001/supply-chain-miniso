import React, { useState } from 'react';
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  Modal,
  Row,
  Steps,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { DollarOutlined, PlusOutlined } from '@ant-design/icons';
import {
  recordFreightInvoice,
  recordFreightSettlementAdvice,
  recordContainerDepositCpo,
  recordEslRelease,
  skipFreightSteps,
} from '../../services/chunkC';
import type { ImportOrder } from '../../domain/types';
import { Role, ShipmentStatus } from '../../domain/enums';
import { useScmDb } from '../../hooks/useScmDb';
import { useRole } from '../../hooks/useRole';
import { formatDate } from '../../utils/dates';
import { money } from '../../utils/format';
import { depositETB } from '../../domain/derived';
import StatusTag from '../../components/StatusTag';
import { SCM_CONFIG } from '../../domain/config';

interface Props { order: ImportOrder; onRefresh: () => void; }

const FREIGHT_STEPS = [
  ShipmentStatus.Settled,
  ShipmentStatus.FreightInvoiceRequested,
  ShipmentStatus.FreightSettled,
  ShipmentStatus.ContainerDepositPaid,
  ShipmentStatus.ReleasedByEsl,
];

const FreightDepositsTab: React.FC<Props> = ({ order, onRefresh }) => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();

  const [freightForm] = Form.useForm();
  const [adviceForm] = Form.useForm();
  const [cpoForm] = Form.useForm();
  const [eslForm] = Form.useForm();
  const [skipForm] = Form.useForm();
  const [modal, setModal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const customs = order.customsId ? db.customs[order.customsId] : undefined;
  const bank = db.banks[order.bankId];
  const isOps = role === Role.OperationsManager;
  const isFinance = role === Role.Finance;
  const isLiaison = role === Role.Liaison;

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); setModal(null); onRefresh(); }
    else message.error(res.message);
  };

  // Find the most advanced shipment for the freight flow
  const shipments = order.shipmentIds.map(id => db.shipments[id]).filter(Boolean);
  const primaryShipment = shipments.find(s => s && FREIGHT_STEPS.includes(s.status)) ?? shipments[0];
  const shId = primaryShipment?.id ?? '';

  const containers = primaryShipment?.containers ?? [];
  const totalDeposit = depositETB(containers);
  const containerCounts = { '20FT': 0, '40FT': 0, '40HC': 0 };
  for (const c of containers) {
    if (c.type in containerCounts) containerCounts[c.type as keyof typeof containerCounts]++;
  }
  const depositBreakdown = Object.entries(containerCounts)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${n} × ${t} = ETB ${(n * (SCM_CONFIG.DEPOSIT_ETB[t] ?? 0)).toLocaleString()}`)
    .join(', ');

  const stepIdx = primaryShipment ? FREIGHT_STEPS.indexOf(primaryShipment.status) : -1;

  const hasContainers = containers.length > 0;
  const skipped = !!primaryShipment?.skipFreightReason;

  return (
    <div>
      {/* KPIs */}
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col span={6}><Card size="small"><div className="kpi-label">Containers</div><div className="kpi-value">{containers.length}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Container deposit (ETB)</div><div className="kpi-value" style={{ color: totalDeposit > 0 ? '#1d4ed8' : undefined }}>{totalDeposit > 0 ? money(totalDeposit, 'ETB') : '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Bank settlement form</div><div className="kpi-value"><Tag>{bank?.settlementFormType ?? '—'}</Tag></div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Status</div><div className="kpi-value">{primaryShipment ? <StatusTag status={primaryShipment.status} /> : '—'}</div></Card></Col>
      </Row>

      {!hasContainers && !skipped && isOps && (
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="No containers recorded. If this is a non-containerized shipment, skip the freight/deposit steps with a reason (GAP-3)."
          action={<Button size="small" onClick={() => setModal('skip')}>Skip steps</Button>} />
      )}

      {skipped && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message={`Freight/deposit steps skipped: ${primaryShipment?.skipFreightReason}`} />
      )}

      {/* Stage pipeline */}
      {!skipped && (
        <Card size="small" title="Freight & deposit pipeline" style={{ marginBottom: 12 }}>
          <Steps size="small" current={stepIdx >= 0 ? stepIdx : 0}
            items={FREIGHT_STEPS.map((s, i) => ({
              title: s.toString().replace('ShipmentStatus.', ''),
              status: i < stepIdx ? 'finish' : i === stepIdx ? 'process' : 'wait',
            }))}
          />
        </Card>
      )}

      {/* Freight invoice — SOP §3.1 */}
      {(() => {
        const bankConfirmed = !!primaryShipment?.originalsAtBank?.confirmed;
        const originalsCollected = !!primaryShipment?.settlement?.originalsCollected;
        const canRequestFreight = bankConfirmed || originalsCollected;
        const freightRoute = bankConfirmed
          ? 'Bank confirmed receipt of originals — copy BL + commercial invoice route (SOP §3.1)'
          : originalsCollected
          ? 'Originals collected after settlement — SOP §2.7 route'
          : null;
        return (
          <Card size="small" title="Freight invoice from ESL (SOP §3.1)" style={{ marginBottom: 12 }}
            extra={isOps && !customs?.freight?.invoiceRef && canRequestFreight &&
              <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => { freightForm.resetFields(); setModal('freight'); }}>Record freight invoice</Button>}>
            {freightRoute && !customs?.freight?.invoiceRef && (
              <Alert type="info" showIcon style={{ marginBottom: 8 }}
                message={<>Route: <strong>{freightRoute}</strong></>} />
            )}
            {customs?.freight ? (
          <Descriptions bordered size="small" column={3}>
            <Descriptions.Item label="Invoice ref">{customs.freight.invoiceRef}</Descriptions.Item>
            <Descriptions.Item label="Invoice date">{formatDate(customs.freight.invoiceDate)}</Descriptions.Item>
            <Descriptions.Item label="Settlement advice">
              {customs.freight.settlementAdviceRef
                ? <Tag color="green">{customs.freight.settlementAdviceRef}</Tag>
                : <Tooltip title="Take the freight invoice to the bank for a settlement advice (SOP §3.2)"><Tag color="orange">Pending</Tag></Tooltip>}
            </Descriptions.Item>
          </Descriptions>
        ) : (
              <Typography.Text type="secondary">
                {(bankConfirmed || originalsCollected)
                  ? 'No freight invoice yet. Send the original BL to ESL.'
                  : 'Available once the bank confirms receipt of originals (SOP §3.1) or originals are collected after settlement (SOP §2.7).'}
              </Typography.Text>
            )}
            {customs?.freight?.invoiceRef && !customs.freight.settlementAdviceRef && (isOps || isLiaison) && (
              <div style={{ marginTop: 8 }}>
                <Button size="small" onClick={() => { adviceForm.resetFields(); setModal('advice'); }}>
                  Record settlement advice
                </Button>
                <Typography.Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
                  Bank form type: <Tag>{bank?.settlementFormType ?? 'letter'}</Tag>
                </Typography.Text>
              </div>
            )}
          </Card>
        );
      })()}

      {/* Container deposit — SOP §3.3 */}
      {hasContainers && (
        <Card size="small" title="Container deposit CPO (SOP §3.3)" style={{ marginBottom: 12 }}
          extra={isFinance && !customs?.deposit?.cpoRef && customs?.freight?.settlementAdviceRef &&
            <Button size="small" type="primary" icon={<DollarOutlined />} onClick={() => { cpoForm.resetFields(); setModal('cpo'); }}>Prepare CPO</Button>}>
          <Row gutter={12}>
            <Col span={12}>
              <Descriptions bordered size="small" column={1}>
                <Descriptions.Item label="Containers">{depositBreakdown || '—'}</Descriptions.Item>
                <Descriptions.Item label="Total deposit"><strong>{money(totalDeposit, 'ETB')}</strong></Descriptions.Item>
                <Descriptions.Item label="CPO ref">{customs?.deposit?.cpoRef ?? <Tag color="orange">Not prepared</Tag>}</Descriptions.Item>
                <Descriptions.Item label="ESL receipt">{customs?.deposit?.receiptRef ?? '—'}</Descriptions.Item>
              </Descriptions>
            </Col>
            <Col span={12}>
              {/* Container table */}
              <Table size="small" pagination={false} dataSource={containers} rowKey="id"
                columns={[
                  { title: 'Container', dataIndex: 'containerNo', render: (v: string) => <Typography.Text code style={{ fontSize: 11 }}>{v}</Typography.Text> },
                  { title: 'Type', dataIndex: 'type', width: 60 },
                  { title: 'Deposit ETB', render: (_: unknown, r) => money(SCM_CONFIG.DEPOSIT_ETB[r.type] ?? 0, 'ETB'), align: 'right' as const },
                ]}
                footer={() => <div style={{ textAlign: 'right', fontWeight: 600 }}>Total: {money(totalDeposit, 'ETB')}</div>}
              />
            </Col>
          </Row>
        </Card>
      )}

      {/* ESL release forms — SOP §3.4-3.5 */}
      {hasContainers && (
        <Card size="small" title="ESL release (SOP §3.4–3.5)" style={{ marginBottom: 12 }}
          extra={(isOps || isLiaison) && customs?.deposit?.cpoRef && !customs?.release?.stampedAgreement &&
            <Button size="small" type="primary" onClick={() => { eslForm.resetFields(); setModal('esl'); }}>Record ESL release</Button>}>
          {customs?.release ? (
            <Descriptions bordered size="small" column={3}>
              <Descriptions.Item label="Forms printed">{customs.release.formsPrinted}</Descriptions.Item>
              <Descriptions.Item label="Settlement receipt">{customs.release.settlementReceipt ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Stamped agreement">{customs.release.stampedAgreement ? <Tag color="green">Yes</Tag> : <Tag color="orange">No</Tag>}</Descriptions.Item>
            </Descriptions>
          ) : (
            <Typography.Text type="secondary">
              {customs?.deposit?.cpoRef ? 'Take freight invoices, settlement advice, CPO and 2 release forms to ESL.' : 'Prepare the container deposit CPO first.'}
            </Typography.Text>
          )}
        </Card>
      )}

      {/* Modals */}
      <Modal title="Record freight invoice from ESL" open={modal === 'freight'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await freightForm.validateFields();
            await run(() => recordFreightInvoice(order.id, shId, { invoiceRef: v.invoiceRef as string, invoiceDate: v.invoiceDate as string }, roleLabel));
          }}>Save</Button>]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Send the original BL to ESL to get the freight invoice. A copy of BL + CI may be used for tracking once the bank confirmed receipt (SOP §3.1)." />
        <Form form={freightForm} layout="vertical">
          <Form.Item name="invoiceRef" label="Freight invoice reference" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="invoiceDate" label="Invoice date" rules={[{ required: true }]}><Input type="date" /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Record freight settlement advice" open={modal === 'advice'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await adviceForm.validateFields();
            await run(() => recordFreightSettlementAdvice(order.id, shId, v.ref as string, roleLabel));
          }}>Save</Button>]}>
        <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          Bank <strong>{bank?.name}</strong> requires a <strong>{bank?.settlementFormType}</strong> (SOP §3.2).
        </Typography.Text>
        <Form form={adviceForm} layout="vertical">
          <Form.Item name="ref" label="Settlement advice reference" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Prepare container deposit CPO" open={modal === 'cpo'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await cpoForm.validateFields();
            await run(() => recordContainerDepositCpo(order.id, shId, v.cpoRef as string, roleLabel));
          }}>Save</Button>]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message={`Auto-calculated from containers: ${depositBreakdown}. Total: ${money(totalDeposit, 'ETB')}`} />
        <Form form={cpoForm} layout="vertical">
          <Form.Item name="cpoRef" label="CPO reference" rules={[{ required: true }]}><Input placeholder="e.g. CPO-DEP-001" /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Record ESL release" open={modal === 'esl'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await eslForm.validateFields();
            await run(() => recordEslRelease(order.id, shId, { settlementReceipt: v.receipt as string, stampedAgreement: true }, roleLabel));
          }}>Save</Button>]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="ESL takes the advice + CPO → converts to their settlement receipt + returns the stamped release agreement (SOP §3.5)." />
        <Form form={eslForm} layout="vertical">
          <Form.Item name="receipt" label="ESL settlement receipt ref" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Skip freight/deposit steps" open={modal === 'skip'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await skipForm.validateFields();
            await run(() => skipFreightSteps(shId, v.reason as string, roleLabel));
          }}>Skip</Button>]}>
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message="GAP-3: Freight and deposit stages apply to containerized shipments. Record a reason for skipping." />
        <Form form={skipForm} layout="vertical">
          <Form.Item name="reason" label="Reason for skipping" rules={[{ required: true }]}><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default FreightDepositsTab;
