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
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { CheckCircleOutlined, PlusOutlined } from '@ant-design/icons';
import {
  recordFinanceSignOff,
  recordNbRegistration,
  recordEslInterchange,
  recordEslPrintout,
  recordMonthlyRefundReport,
  closeOrder,
} from '../../services/chunkC';
import type { ImportOrder } from '../../domain/types';
import { OrderStage, Role, ShipmentStatus } from '../../domain/enums';
import { useScmDb } from '../../hooks/useScmDb';
import { useRole } from '../../hooks/useRole';
import { formatDate } from '../../utils/dates';
import { money } from '../../utils/format';
import { unshippedBalanceUSD } from '../../domain/derived';
import StatusTag from '../../components/StatusTag';
import { C } from '../../theme/tokens';

interface Props { order: ImportOrder; onRefresh: () => void; }

const CloseOutTab: React.FC<Props> = ({ order, onRefresh }) => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const today = db.demoToday;

  const [financeForm] = Form.useForm();
  const [nbForm] = Form.useForm();
  const [interchangeForm] = Form.useForm();
  const [printoutForm] = Form.useForm();
  const [refundForm] = Form.useForm();
  const [modal, setModal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const co = order.closeOutId ? db.closeOuts[order.closeOutId] : undefined;
  const isFinance = role === Role.Finance;
  const isLiaison = role === Role.Liaison;
  const isOps = role === Role.OperationsManager;

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); setModal(null); onRefresh(); }
    else message.error(res.message);
  };

  const shipments = order.shipmentIds.map(id => db.shipments[id]).filter(Boolean);
  const allDelivered = shipments.length > 0 && shipments.every(s => s && [
    ShipmentStatus.DeliveredToWarehouse, ShipmentStatus.Received,
    ShipmentStatus.FinanceCloseOut, ShipmentStatus.DepositRefundPending,
    ShipmentStatus.Closed,
  ].includes(s.status));

  const unshipped = unshippedBalanceUSD(db, order);
  const fxCancelled = db.fxAllocations[order.fxAllocationId ?? '']?.cancellation?.requested ?? false;
  const canClose = co?.financeSignOff && co.nbRegistration && co.eslInterchange?.printout?.received &&
    shipments.every(s => s?.status === ShipmentStatus.Closed) &&
    (unshipped < 0.01 || fxCancelled);

  // Derive current month for refund report
  const currentMonth = today.slice(0, 7); // YYYY-MM

  return (
    <div>
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col span={6}><Card size="small"><div className="kpi-label">Finance sign-off</div><div className="kpi-value">{co?.financeSignOff ? <Tag color="green">Done</Tag> : <Tag>Pending</Tag>}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">NB registration</div><div className="kpi-value">{co?.nbRegistration ? <Tag color="green">Done</Tag> : <Tag>Pending</Tag>}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">ESL refund</div><div className="kpi-value">{co?.eslInterchange?.printout?.refundETB ? money(co.eslInterchange.printout.refundETB, 'ETB') : '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Order stage</div><div className="kpi-value"><StatusTag status={order.stage} /></div></Card></Col>
      </Row>

      {!allDelivered && (
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Close-out can begin once all shipments have been delivered to the warehouse." />
      )}

      {/* SOP §4.1 — Finance sign-off */}
      <Card size="small" title="Finance sign-off and transitor costs (SOP §4.1)" style={{ marginBottom: 12 }}
        extra={isFinance && !co?.financeSignOff && allDelivered &&
          <Button size="small" type="primary" onClick={() => { financeForm.resetFields(); setModal('finance'); }}>Record sign-off</Button>}>
        {co?.financeSignOff ? (
          <Descriptions bordered size="small" column={3}>
            <Descriptions.Item label="Signed by">{co.financeSignOff.signedBy}</Descriptions.Item>
            <Descriptions.Item label="Date">{formatDate(co.financeSignOff.date)}</Descriptions.Item>
            {co.transitorCosts && (
              <>
                <Descriptions.Item label="Declaration cost (ETB)">{money(co.transitorCosts.declaration, 'ETB')}</Descriptions.Item>
                <Descriptions.Item label="Removal cost (ETB)">{money(co.transitorCosts.removal, 'ETB')}</Descriptions.Item>
                <Descriptions.Item label="Other costs (ETB)">{money(co.transitorCosts.other, 'ETB')}</Descriptions.Item>
                <Descriptions.Item label="Total (ETB)">{money(co.transitorCosts.declaration + co.transitorCosts.removal + co.transitorCosts.other, 'ETB')}</Descriptions.Item>
              </>
            )}
          </Descriptions>
        ) : (
          <Typography.Text type="secondary">Finance receives a copy of the full document set, signs it, and records transitor costs (SOP §4.1, N.B.).</Typography.Text>
        )}
      </Card>

      {/* SOP §4.2 — National Bank registration */}
      <Card size="small" title="National Bank registration (SOP §4.2)" style={{ marginBottom: 12 }}
        extra={(isOps || isLiaison) && co?.financeSignOff && !co.nbRegistration &&
          <Button size="small" type="primary" onClick={() => { nbForm.resetFields(); setModal('nb'); }}>Register</Button>}>
        {co?.nbRegistration ? (
          <Descriptions bordered size="small" column={3}>
            <Descriptions.Item label="Declaration ref">{co.nbRegistration.declarationRef}</Descriptions.Item>
            <Descriptions.Item label="Commercial Invoice ref">{co.nbRegistration.commercialInvoiceRef}</Descriptions.Item>
            <Descriptions.Item label="Date">{formatDate(co.nbRegistration.date)}</Descriptions.Item>
          </Descriptions>
        ) : (
          <Typography.Text type="secondary">Send declaration + commercial invoice to the National Bank for registration (SOP §4.2).</Typography.Text>
        )}
      </Card>

      {/* SOP §4.3-4.4 — ESL interchanges and refund */}
      <Card size="small" title="ESL interchanges and deposit refund (SOP §4.3–4.4)" style={{ marginBottom: 12 }}
        extra={isFinance && co?.nbRegistration && !co.eslInterchange?.sentDate &&
          <Button size="small" type="primary" onClick={() => { interchangeForm.resetFields(); setModal('interchange'); }}>Send interchanges</Button>}>
        {co?.eslInterchange ? (
          <>
            <Descriptions bordered size="small" column={3}>
              <Descriptions.Item label="IN refs">{co.eslInterchange.inRefs.join(', ')}</Descriptions.Item>
              <Descriptions.Item label="Sent date">{formatDate(co.eslInterchange.sentDate)}</Descriptions.Item>
              <Descriptions.Item label="Deposit cash sales original">{co.eslInterchange.depositCashSalesOriginal ? 'Yes' : 'No'}</Descriptions.Item>
              <Descriptions.Item label="Original BL">{co.eslInterchange.blOriginal ? 'Yes' : 'No'}</Descriptions.Item>
            </Descriptions>
            {co.eslInterchange?.printout ? (
              <Descriptions bordered size="small" column={3} style={{ marginTop: 8 }}>
                <Descriptions.Item label="Deposit (ETB)">{money(co.eslInterchange.printout.depositETB, 'ETB')}</Descriptions.Item>
                <Descriptions.Item label="Demurrage (ETB)">{money(co.eslInterchange.printout.demurrageETB, 'ETB')}</Descriptions.Item>
                <Descriptions.Item label="Refund (ETB)">{money(co.eslInterchange.printout.refundETB, 'ETB')}</Descriptions.Item>
              </Descriptions>
            ) : (
              <div style={{ marginTop: 8 }}>
                {isFinance && (
                  <Button size="small" type="primary" onClick={() => { printoutForm.resetFields(); setModal('printout'); }}>Record ESL printout</Button>
                )}
                <Typography.Text type="secondary" style={{ marginLeft: 8 }}>Waiting for ESL printout (original to Finance, SOP §4.4).</Typography.Text>
              </div>
            )}
          </>
        ) : (
          <Typography.Text type="secondary">Send interchanges (IN), deposit cash sales original and original BL to ESL to get the deposit refund printout (SOP §4.3).</Typography.Text>
        )}
      </Card>

      {/* SOP §4.5 — Monthly refund report */}
      <Card size="small" title="Monthly ESL refund report (SOP §4.5)" style={{ marginBottom: 12 }}
        extra={isLiaison &&
          <Button size="small" icon={<PlusOutlined />} onClick={() => { refundForm.resetFields(); refundForm.setFieldsValue({ month: currentMonth, collectedBy: roleLabel }); setModal('refund'); }}>
            Collect report
          </Button>}>
        {(co?.monthlyRefundReports.length ?? 0) > 0 ? (
          <Table size="small" pagination={false} dataSource={co!.monthlyRefundReports} rowKey="month"
            columns={[
              { title: 'Month', dataIndex: 'month' },
              { title: 'Collected by', dataIndex: 'collectedBy', render: (v?: string) => v ?? '—' },
              { title: 'Date', dataIndex: 'date', render: (v?: string) => formatDate(v) },
            ]}
          />
        ) : (
          <Typography.Text type="secondary">Liaison collects the ESL refund report at the end of every month (SOP §4.5).</Typography.Text>
        )}
      </Card>

      {/* Close order */}
      {order.stage !== OrderStage.Closed && (
        <Card size="small" title="Close order">
          {!canClose ? (
            <Space direction="vertical" size={4}>
              <Typography.Text type="secondary">Prerequisites before closing:</Typography.Text>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
                <li style={{ color: co?.financeSignOff ? C.success : C.error }}>Finance sign-off {co?.financeSignOff ? '✓' : '✗'}</li>
                <li style={{ color: co?.nbRegistration ? C.success : C.error }}>National Bank registration {co?.nbRegistration ? '✓' : '✗'}</li>
                <li style={{ color: co?.eslInterchange?.printout?.received ? C.success : C.error }}>ESL interchange printout received {co?.eslInterchange?.printout?.received ? '✓' : '✗'}</li>
                <li style={{ color: shipments.every(s => s?.status === ShipmentStatus.Closed) ? C.success : C.error }}>
                  All shipments closed {shipments.every(s => s?.status === ShipmentStatus.Closed) ? '✓' : `✗ (${shipments.filter(s => s?.status !== ShipmentStatus.Closed).length} open)`}
                </li>
                {unshipped > 0.01 && (
                  <li style={{ color: fxCancelled ? C.success : C.error }}>
                    Unshipped balance USD {unshipped.toFixed(2)} — {fxCancelled ? 'cancellation recorded ✓' : 'cancellation required ✗'}
                  </li>
                )}
              </ul>
            </Space>
          ) : (
            isFinance && (
              <Popconfirm title="Close this order? This cannot be undone." onConfirm={() => run(() => closeOrder(order.id, roleLabel))}>
                <Button type="primary" icon={<CheckCircleOutlined />}>Close Order</Button>
              </Popconfirm>
            )
          )}
        </Card>
      )}

      {/* Modals */}
      <Modal title="Finance sign-off (SOP §4.1)" open={modal === 'finance'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await financeForm.validateFields();
            await run(() => recordFinanceSignOff(order.id, {
              signedBy: v.signedBy as string,
              transitorCosts: { declaration: v.declaration as number, removal: v.removal as number, other: v.other as number },
            }, roleLabel));
          }}>Save</Button>]}>
        <Form form={financeForm} layout="vertical" initialValues={{ signedBy: 'Finance Department', declaration: 0, removal: 0, other: 0 }}>
          <Form.Item name="signedBy" label="Signed by" rules={[{ required: true }]}><Input /></Form.Item>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>Transitor costs (ETB, N.B. §4.1):</Typography.Text>
          <Row gutter={12}>
            <Col span={8}><Form.Item name="declaration" label="Declaration"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="removal" label="Removal"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="other" label="Other"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>

      <Modal title="National Bank registration (SOP §4.2)" open={modal === 'nb'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await nbForm.validateFields();
            await run(() => recordNbRegistration(order.id, { declarationRef: v.decRef as string, commercialInvoiceRef: v.ciRef as string, date: today }, roleLabel));
          }}>Register</Button>]}>
        <Form form={nbForm} layout="vertical">
          <Form.Item name="decRef" label="Declaration reference" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="ciRef" label="Commercial invoice reference" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Send interchanges to ESL (SOP §4.3)" open={modal === 'interchange'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await interchangeForm.validateFields();
            const inRefs = (v.inRefs as string).split('\n').map((s: string) => s.trim()).filter(Boolean);
            await run(() => recordEslInterchange(order.id, { inRefs, depositCashSalesOriginal: v.depositOriginal as boolean ?? true, blOriginal: v.blOriginal as boolean ?? true, sentDate: today }, roleLabel));
          }}>Send</Button>]}>
        <Form form={interchangeForm} layout="vertical" initialValues={{ depositOriginal: true, blOriginal: true }}>
          <Form.Item name="inRefs" label="Interchange IN references (one per line)" rules={[{ required: true }]}><Input.TextArea rows={3} /></Form.Item>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="depositOriginal" label="Deposit cash sales original included?"><Tag color="blue">Yes (required)</Tag></Form.Item></Col>
            <Col span={12}><Form.Item name="blOriginal" label="Original BL included?"><Tag color="blue">Yes (required)</Tag></Form.Item></Col>
          </Row>
        </Form>
      </Modal>

      <Modal title="Record ESL printout (SOP §4.4)" open={modal === 'printout'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await printoutForm.validateFields();
            await run(() => recordEslPrintout(order.id, { depositETB: v.deposit as number, demurrageETB: v.demurrage as number, refundETB: v.refund as number }, roleLabel));
          }}>Save</Button>]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }} message="ESL printout lists deposit, demurrage and refund. Original goes to Finance (SOP §4.4)." />
        <Form form={printoutForm} layout="vertical" initialValues={{ demurrage: 0 }}>
          <Row gutter={12}>
            <Col span={8}><Form.Item name="deposit" label="Deposit (ETB)" rules={[{ required: true }]}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="demurrage" label="Demurrage (ETB)"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="refund" label="Refund (ETB)" rules={[{ required: true }]}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>

      <Modal title="Collect monthly refund report (SOP §4.5)" open={modal === 'refund'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await refundForm.validateFields();
            await run(() => recordMonthlyRefundReport(order.id, { month: v.month as string, collectedBy: v.collectedBy as string }, roleLabel));
          }}>Record</Button>]}>
        <Form form={refundForm} layout="vertical">
          <Form.Item name="month" label="Month (YYYY-MM)" rules={[{ required: true }]}><Input placeholder="e.g. 2026-10" /></Form.Item>
          <Form.Item name="collectedBy" label="Collected by" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default CloseOutTab;
