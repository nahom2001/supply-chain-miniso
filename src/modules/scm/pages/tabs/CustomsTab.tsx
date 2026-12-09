import React, { useState } from 'react';
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Checkbox,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from 'antd';
import { CheckCircleOutlined, PlusOutlined, TruckOutlined } from '@ant-design/icons';
import {
  recordTransitorHandover,
  recordTaxQuote,
  recordTaxCpo,
  addCustomsDailyUpdate,
  recordCocAndIrp,
  recordRemovalInstruction,
  recordWarehousePayment,
  recordDeliveryNote,
  HANDOVER_ITEMS,
} from '../../services/chunkC';
import type { ImportOrder } from '../../domain/types';
import { Role, ShipmentStatus } from '../../domain/enums';
import { useScmDb } from '../../hooks/useScmDb';
import { useRole } from '../../hooks/useRole';
import { formatDate } from '../../utils/dates';
import { money } from '../../utils/format';
import StatusTag from '../../components/StatusTag';

interface Props { order: ImportOrder; onRefresh: () => void; }

const CustomsTab: React.FC<Props> = ({ order, onRefresh }) => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const today = db.demoToday;

  const [handoverForm] = Form.useForm();
  const [taxForm] = Form.useForm();
  const [cpoForm] = Form.useForm();
  const [updateForm] = Form.useForm();
  const [cocForm] = Form.useForm();
  const [removalForm] = Form.useForm();
  const [paymentForm] = Form.useForm();
  const [deliveryForm] = Form.useForm();
  const [modal, setModal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [handoverItems, setHandoverItems] = useState(HANDOVER_ITEMS.map(i => ({ ...i, present: false })));

  const customs = order.customsId ? db.customs[order.customsId] : undefined;
  const isOps = role === Role.OperationsManager;
  const isFinance = role === Role.Finance;
  const isLiaison = role === Role.Liaison;
  const isImport = role === Role.ImportManager;
  const isWarehouse = role === Role.Warehouse;

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); setModal(null); onRefresh(); }
    else message.error(res.message);
  };

  // Primary active shipment
  const shipments = order.shipmentIds.map(id => db.shipments[id]).filter(Boolean);
  const primaryShipment = shipments.find(s => s && [
    ShipmentStatus.ReleasedByEsl, ShipmentStatus.HandedToTransitor,
    ShipmentStatus.TaxQuoted, ShipmentStatus.TaxPaid, ShipmentStatus.InCustoms,
    ShipmentStatus.AwaitingRemovalInstruction, ShipmentStatus.RemovalScheduled,
    ShipmentStatus.DeliveredToWarehouse,
  ].includes(s.status)) ?? shipments[0];
  const shId = primaryShipment?.id ?? '';

  // COC-required lines
  const cocLines = order.proforma.lines.filter(l => db.products[l.productId]?.cocRequired);
  const hasCocItems = cocLines.length > 0;
  const cocRecorded = !!(customs?.coc?.cocDocRef && customs.coc.importReleasePermitRef);

  return (
    <div>
      {/* KPI row */}
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col span={6}><Card size="small"><div className="kpi-label">Status</div><div className="kpi-value">{primaryShipment ? <StatusTag status={primaryShipment.status} /> : '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Transitor</div><div className="kpi-value" style={{ fontSize: 13 }}>{customs?.transitorId ? db.transitors[customs.transitorId]?.name ?? customs.transitorId : '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Tax amount (ETB)</div><div className="kpi-value">{customs?.tax?.quoteAmountETB ? money(customs.tax.quoteAmountETB, 'ETB') : '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Daily updates</div><div className="kpi-value">{customs?.dailyUpdates.length ?? 0}</div></Card></Col>
      </Row>

      {hasCocItems && !cocRecorded && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          icon={<CheckCircleOutlined />}
          message={`${cocLines.length} line(s) require COC + Import Release Permit before removal can be scheduled (WF 8).`}
          action={isOps && <Button size="small" onClick={() => { cocForm.resetFields(); setModal('coc'); }}>Record COC & IRP</Button>}
        />
      )}

      {/* Handover checklist — SOP §3.6 */}
      <Card size="small" title="Transitor handover — 10-item checklist (SOP §3.6)" style={{ marginBottom: 12 }}
        extra={(isOps || isLiaison) && primaryShipment?.status === ShipmentStatus.ReleasedByEsl &&
          <Button size="small" type="primary" onClick={() => setModal('handover')}>Record handover</Button>}>
        {customs?.handover ? (
          <>
            <Descriptions bordered size="small" column={2} style={{ marginBottom: 8 }}>
              <Descriptions.Item label="Recipient signed copy">
                {customs.handover.recipientSignedCopy ? <Tag color="green">Yes</Tag> : <Tag color="error">No</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="Transitor">{customs.transitorId ? db.transitors[customs.transitorId]?.name : '—'}</Descriptions.Item>
            </Descriptions>
            <Table size="small" pagination={false} dataSource={customs.handover.items} rowKey="label"
              columns={[
                { title: 'Item', dataIndex: 'label' },
                { title: 'Present', dataIndex: 'present', width: 80, render: (v: boolean) => v ? <Tag color="success">Yes</Tag> : <Tag color="error">Missing</Tag> },
              ]}
            />
          </>
        ) : (
          <Typography.Text type="secondary">Not handed over yet. ESL release must be complete first.</Typography.Text>
        )}
      </Card>

      {/* Tax — SOP §3.7-3.8 */}
      <Card size="small" title="Tax and customs (SOP §3.7–3.8)" style={{ marginBottom: 12 }}>
        <Row gutter={12}>
          <Col span={12}>
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label="Tax quote">
                {customs?.tax?.quoteAmountETB ? (
                  <>{money(customs.tax.quoteAmountETB, 'ETB')} on {formatDate(customs.tax.quoteDate)}</>
                ) : (
                  <Tooltip title="Tax amount expected from transitor a day after handover (SOP §3.7)">
                    <Tag color="orange">Pending</Tag>
                  </Tooltip>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="CPO ref">{customs?.tax?.cpoRef ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="CPO delivered">{formatDate(customs?.tax?.deliveredDate)}</Descriptions.Item>
              <Descriptions.Item label="Paid">{customs?.tax?.paidDate ? <Tag color="green">{formatDate(customs.tax.paidDate)}</Tag> : '—'}</Descriptions.Item>
            </Descriptions>
            <Space wrap style={{ marginTop: 8 }}>
              {!customs?.tax?.quoteAmountETB && customs?.handover && isOps && (
                <Button size="small" onClick={() => { taxForm.resetFields(); setModal('tax'); }}>Record tax quote</Button>
              )}
              {customs?.tax?.quoteAmountETB && !customs.tax.cpoRef && isFinance && (
                <Button size="small" type="primary" onClick={() => { cpoForm.resetFields(); setModal('taxCpo'); }}>Prepare tax CPO</Button>
              )}
              {customs?.tax?.cpoRef && !customs.tax.paidDate && (isOps || isLiaison) && (
                <Button size="small" onClick={() => run(() => recordTaxCpo(order.id, shId, { cpoRef: customs.tax!.cpoRef!, deliveredDate: today }, roleLabel))}>
                  Mark CPO delivered
                </Button>
              )}
            </Space>
          </Col>
          <Col span={12}>
            {/* Daily updates */}
            <Card size="small" title="Daily updates" style={{ height: '100%' }}
              extra={(isOps || isLiaison) && customs?.handover && (
                <Button size="small" icon={<PlusOutlined />} onClick={() => { updateForm.resetFields(); setModal('update'); }}>Add update</Button>
              )}>
              {(customs?.dailyUpdates.length ?? 0) > 0 ? (
                <Timeline mode="left" items={customs!.dailyUpdates.map(u => ({
                  label: formatDate(u.date), children: u.note,
                }))} />
              ) : (
                <Typography.Text type="secondary">No updates yet.</Typography.Text>
              )}
            </Card>
          </Col>
        </Row>
      </Card>

      {/* COC & IRP — WF 8 */}
      {hasCocItems && (
        <Card size="small" title="COC and Import Release Permit (WF 8)" style={{ marginBottom: 12 }}
          extra={isOps && !cocRecorded && <Button size="small" onClick={() => { cocForm.resetFields(); setModal('coc'); }}>Record COC & IRP</Button>}>
          {customs?.coc ? (
            <Descriptions bordered size="small" column={3}>
              <Descriptions.Item label="COC doc ref">{customs.coc.cocDocRef ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Import Release Permit">{customs.coc.importReleasePermitRef ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="COC lines">{customs.coc.lineIds.length}</Descriptions.Item>
            </Descriptions>
          ) : (
            <Typography.Text type="secondary">COC and Import Release Permit not yet recorded.</Typography.Text>
          )}
        </Card>
      )}

      {/* Removal instruction — SOP §3.9-3.11 */}
      <Card size="small" title="Removal instruction and delivery (SOP §3.9–3.12)" style={{ marginBottom: 12 }}>
        <Descriptions bordered size="small" column={3} style={{ marginBottom: 8 }}>
          <Descriptions.Item label="Removal date">{formatDate(customs?.removal?.date)}</Descriptions.Item>
          <Descriptions.Item label="Warehouse">{customs?.removal?.warehouseId ? db.warehouses[customs.removal.warehouseId]?.name ?? customs.removal.warehouseId : '—'}</Descriptions.Item>
          <Descriptions.Item label="Decided by">{customs?.removal?.decidedBy ?? '—'}</Descriptions.Item>
          <Descriptions.Item label="Warehouse payment">
            {customs?.removal?.warehousePayment
              ? <><Tag>{customs.removal.warehousePayment.bank}</Tag> {customs.removal.warehousePayment.ref}</>
              : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="Delivery note">
            {customs?.deliveryNote
              ? <><Tag color="green">Signed</Tag> by {customs.deliveryNote.signedBy} on {formatDate(customs.deliveryNote.date)}</>
              : <Tag>Not yet</Tag>}
          </Descriptions.Item>
        </Descriptions>
        <Space wrap>
          {!customs?.removal?.date && isImport && customs?.handover && (
            <Button size="small" type="primary" icon={<TruckOutlined />}
              onClick={() => { removalForm.resetFields(); setModal('removal'); }}>
              {hasCocItems && !cocRecorded ? <Tooltip title="COC and Import Release Permit must be recorded first (WF 8)"><span>Record removal instruction</span></Tooltip> : 'Record removal instruction'}
            </Button>
          )}
          {customs?.removal?.date && !customs.removal.warehousePayment && (isOps || isLiaison) && (
            <Button size="small" onClick={() => { paymentForm.resetFields(); setModal('payment'); }}>Record warehouse payment</Button>
          )}
          {customs?.removal?.warehousePayment && !customs.deliveryNote && isWarehouse && (
            <Button size="small" type="primary" icon={<CheckCircleOutlined />}
              onClick={() => { deliveryForm.resetFields(); setModal('delivery'); }}>Sign delivery note</Button>
          )}
        </Space>
      </Card>

      {/* ── Modals ── */}
      <Modal title="Record transitor handover (SOP §3.6)" open={modal === 'handover'} width={600} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await handoverForm.validateFields();
            const missing = handoverItems.filter(i => !i.present).map(i => i.label);
            if (missing.length > 0) {
              message.error(`All 10 items must be present before recording handover. Missing: ${missing.join(', ')}`);
              return;
            }
            await run(() => recordTransitorHandover(order.id, shId, {
              transitorId: v.transitorId as string,
              items: handoverItems,
              recipientSignedCopy: v.signed as boolean,
            }, roleLabel));
          }}>Record handover</Button>]}>
        <Form form={handoverForm} layout="vertical">
          <Form.Item name="transitorId" label="Transitor" rules={[{ required: true }]}>
            <Select options={Object.values(db.transitors).map(t => ({ value: t.id, label: t.name }))} />
          </Form.Item>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>10-item package checklist (SOP §3.6):</Typography.Text>
          {handoverItems.map((item, idx) => (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Checkbox checked={item.present} onChange={e => setHandoverItems(prev => prev.map((p, i) => i === idx ? { ...p, present: e.target.checked } : p))} />
              <Typography.Text style={{ fontSize: 13 }}>{item.label}</Typography.Text>
              {!item.present && <Tag color="error">Missing</Tag>}
            </div>
          ))}
          <Form.Item name="signed" valuePropName="checked" style={{ marginTop: 12 }} rules={[{ required: true, message: 'Recipient must sign the copy.' }]}>
            <Checkbox>Recipient signed the copy of the submission form (required by SOP §3.6)</Checkbox>
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Record tax quote from transitor (SOP §3.7)" open={modal === 'tax'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await taxForm.validateFields();
            await run(() => recordTaxQuote(order.id, shId, { amountETB: v.amount as number, quoteDate: v.date as string }, roleLabel));
          }}>Save</Button>]}>
        <Form form={taxForm} layout="vertical">
          <Form.Item name="amount" label="Tax amount (ETB)" rules={[{ required: true }]}><InputNumber min={1} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="date" label="Quote date" initialValue={today} rules={[{ required: true }]}><Input type="date" /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Prepare tax CPO" open={modal === 'taxCpo'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await cpoForm.validateFields();
            await run(() => recordTaxCpo(order.id, shId, { cpoRef: v.ref as string, deliveredDate: v.delivered as string }, roleLabel));
          }}>Save</Button>]}>
        <Form form={cpoForm} layout="vertical">
          <Form.Item name="ref" label="Tax CPO reference" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="delivered" label="Delivered date" initialValue={today}><Input type="date" /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Add daily customs update (SOP §3.8)" open={modal === 'update'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await updateForm.validateFields();
            await run(() => addCustomsDailyUpdate(order.id, shId, v.note as string, roleLabel));
          }}>Add</Button>]}>
        <Form form={updateForm} layout="vertical">
          <Form.Item name="note" label="Update" rules={[{ required: true }]}><Input.TextArea rows={2} placeholder="e.g. Customs processing in progress, expected clearance tomorrow." /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Record COC and Import Release Permit (WF 8)" open={modal === 'coc'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await cocForm.validateFields();
            await run(() => recordCocAndIrp(order.id, { lineIds: cocLines.map(l => l.id), cocDocRef: v.cocRef as string, importReleasePermitRef: v.irpRef as string }, roleLabel));
          }}>Save</Button>]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message={`Present the COC to the regulator to obtain an Import Release Permit (WF 8). Required for: ${cocLines.map(l => l.description.slice(0, 30)).join(', ')}.`} />
        <Form form={cocForm} layout="vertical">
          <Form.Item name="cocRef" label="COC document reference" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="irpRef" label="Import Release Permit reference" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Record removal instruction (SOP §3.9–3.10)" open={modal === 'removal'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await removalForm.validateFields();
            await run(() => recordRemovalInstruction(order.id, shId, { date: v.date as string, warehouseId: v.warehouse as string, decidedBy: roleLabel }, roleLabel));
          }}>Record</Button>]}>
        <Form form={removalForm} layout="vertical">
          <Form.Item name="date" label="Removal date" rules={[{ required: true }]}><Input type="date" /></Form.Item>
          <Form.Item name="warehouse" label="Warehouse" rules={[{ required: true }]}>
            <Select options={Object.values(db.warehouses).map(w => ({ value: w.id, label: w.name }))} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Record warehouse payment (SOP §3.11)" open={modal === 'payment'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await paymentForm.validateFields();
            await run(() => recordWarehousePayment(order.id, { bank: v.bank as 'Commercial Bank' | 'United Bank', ref: v.ref as string, date: today }, roleLabel));
          }}>Save</Button>]}>
        <Form form={paymentForm} layout="vertical">
          <Form.Item name="bank" label="Bank" rules={[{ required: true }]}>
            <Select options={[{ value: 'Commercial Bank', label: 'Commercial Bank' }, { value: 'United Bank', label: 'United Bank' }]} />
          </Form.Item>
          <Form.Item name="ref" label="Transfer reference" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Sign delivery note (SOP §3.12)" open={modal === 'delivery'} onCancel={() => setModal(null)}
        footer={[<Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await deliveryForm.validateFields();
            await run(() => recordDeliveryNote(order.id, shId, { signedBy: v.signedBy as string, date: today }, roleLabel));
          }}>Sign</Button>]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="The warehouse responsible person signs the delivery note when containers are unloaded (SOP §3.12)." />
        <Form form={deliveryForm} layout="vertical">
          <Form.Item name="signedBy" label="Signed by (responsible person)" rules={[{ required: true }]} initialValue="Warehouse responsible person"><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default CustomsTab;
