import React, { useState } from 'react';
import {
  Alert,
  App as AntApp,
  Badge,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Tag,
  Typography,
} from 'antd';
import { BankOutlined, EditOutlined, StopOutlined } from '@ant-design/icons';
import { useScmDb } from '../../hooks/useScmDb';
import { useRole } from '../../hooks/useRole';
import {
  createFxRequest,
  recordFxApproval,
  registerEsw,
  updateMarginRequest,
  recordFxCancellation,
} from '../../services';
import type { ImportOrder } from '../../domain/types';
import { PaymentTerm, Role } from '../../domain/enums';
import { formatDate } from '../../utils/dates';
import { money } from '../../utils/format';
import FxCountdownTag from '../../components/FxCountdownTag';
import StatusTag from '../../components/StatusTag';
import { fxAllocationState, unshippedBalanceUSD } from '../../domain/derived';
import { FxAllocationState, OrderStage } from '../../domain/enums';
import { Abbr } from '../../components/AbbreviationTooltip';
import { C } from '../../theme/tokens';

interface Props { order: ImportOrder; onRefresh: () => void; }

const BankFxTab: React.FC<Props> = ({ order, onRefresh }) => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const [fxForm] = Form.useForm();
  const [marginForm] = Form.useForm();
  const [eswForm] = Form.useForm();
  const [approvalForm] = Form.useForm();
  const [cancelForm] = Form.useForm();
  const [modal, setModal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fx = order.fxAllocationId ? db.fxAllocations[order.fxAllocationId] : undefined;
  const bank = db.banks[order.bankId];
  const fxState = fxAllocationState(fx, db.demoToday);
  const isOpsOrImport = role === Role.OperationsManager || role === Role.ImportManager;

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); setModal(null); onRefresh(); }
    else message.error(res.message);
  };

  const unshipped = unshippedBalanceUSD(db, order);

  return (
    <div>
      {/* ── Summary bar ── */}
      <Descriptions bordered size="small" column={4} style={{ marginBottom: 16 }}>
        <Descriptions.Item label="Bank">
          <span style={{ color: C.textMain }}>{bank ? bank.name : '—'}</span>
          {bank?.branch && <div style={{ fontSize: 12, color: C.muted }}>{bank.branch}</div>}
        </Descriptions.Item>
        <Descriptions.Item label="Payment term"><Tag>{order.paymentTerm}</Tag></Descriptions.Item>
        <Descriptions.Item label="FX window"><FxCountdownTag approvalDate={fx?.approval?.date} /></Descriptions.Item>
        <Descriptions.Item label="Unshipped balance">
          <span style={{ color: unshipped > 0 ? C.primary : undefined }}>{money(unshipped)}</span>
        </Descriptions.Item>
      </Descriptions>

      {fxState === FxAllocationState.Expired && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }}
          message="FX allocation has expired. Register on ESW is blocked. Contact the bank to extend." />
      )}
      {fxState === FxAllocationState.ExpiringSoon && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message={<>FX allocation expires soon — register on <Abbr k="ESW" /> immediately.</>} />
      )}

      {/* ── FX request section ── */}
      <Card
        size="small"
        title={<><BankOutlined /> FX request</>}
        style={{ marginBottom: 12 }}
        extra={
          !fx && isOpsOrImport && (
            <Button size="small" type="primary" onClick={() => setModal('newFx')}>Submit FX request</Button>
          )
        }
      >
        {fx ? (
          <Descriptions bordered size="small" column={3}>
            <Descriptions.Item label="Request ref">{fx.requestRef}</Descriptions.Item>
            <Descriptions.Item label="Request date">{formatDate(fx.requestDate)}</Descriptions.Item>
            <Descriptions.Item label="Status">
              <StatusTag status={order.stage} />
            </Descriptions.Item>
            {fx.approval && (
              <>
                <Descriptions.Item label="Approval ref">{fx.approval.ref}</Descriptions.Item>
                <Descriptions.Item label="Approval date">{formatDate(fx.approval.date)}</Descriptions.Item>
                <Descriptions.Item label="15-day window"><FxCountdownTag approvalDate={fx.approval.date} /></Descriptions.Item>
              </>
            )}
            {fx.eswRegistration && (
              <>
                <Descriptions.Item label="ESW ref">{fx.eswRegistration.ref}</Descriptions.Item>
                <Descriptions.Item label="ESW reg. date">{formatDate(fx.eswRegistration.date)}</Descriptions.Item>
                <Descriptions.Item label="Attached docs">
                  {fx.eswRegistration.attachedDocs.join(', ')}
                </Descriptions.Item>
              </>
            )}
          </Descriptions>
        ) : (
          <Typography.Text type="secondary">No FX request yet. Submit after the proforma is approved.</Typography.Text>
        )}

        {fx && !fx.approval && isOpsOrImport && (
          <div style={{ marginTop: 12 }}>
            <Button size="small" icon={<EditOutlined />} onClick={() => setModal('fxApproval')}>Record FX approval</Button>
          </div>
        )}
        {fx?.approval && !fx.eswRegistration && isOpsOrImport && (
          <div style={{ marginTop: 12 }}>
            <Button size="small" icon={<EditOutlined />} onClick={() => setModal('esw')}>Register on ESW</Button>
          </div>
        )}
      </Card>

      {/* ── Margin request ── */}
      <Card
        size="small"
        title="Margin request (optional)"
        style={{ marginBottom: 12 }}
        extra={
          fx && isOpsOrImport && (
            <Button size="small" onClick={() => { marginForm.setFieldsValue(fx.margin ?? {}); setModal('margin'); }}>
              <EditOutlined /> {fx.margin?.needed ? 'Edit' : 'Set margin decision'}
            </Button>
          )
        }
      >
        {fx?.margin ? (
          fx.margin.needed ? (
            <Descriptions bordered size="small" column={3}>
              <Descriptions.Item label="Letter ref">{fx.margin.letterRef ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Supplier">{fx.margin.supplierName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Invoice value">{money(fx.margin.invoiceValueUSD)}</Descriptions.Item>
              <Descriptions.Item label="Status"><Tag>{fx.margin.status ?? 'pending'}</Tag></Descriptions.Item>
            </Descriptions>
          ) : (
            <Badge status="default" text="Import Manager decided: no margin request needed." />
          )
        ) : (
          <Typography.Text type="secondary">Not set.</Typography.Text>
        )}
      </Card>

      {/* ── Balance cancellation ── */}
      {order.stage === OrderStage.PartiallyShipped && unshipped > 0 && role === Role.ImportManager && (
        <Card size="small" title="Balance cancellation" style={{ marginBottom: 12 }}>
          <Alert type="info" showIcon style={{ marginBottom: 8 }}
            message={<>Unshipped balance: <strong>{money(unshipped)}</strong>. If the supplier confirms no further shipment, cancel the remaining allocated amount.</>} />
          <Button danger size="small" icon={<StopOutlined />} onClick={() => setModal('cancel')}>
            Request balance cancellation
          </Button>
          {fx?.cancellation?.requested && (
            <Descriptions bordered size="small" column={2} style={{ marginTop: 8 }}>
              <Descriptions.Item label="Reason">{fx.cancellation.reason}</Descriptions.Item>
              <Descriptions.Item label="Supplier confirmation">{fx.cancellation.supplierConfirmationRef}</Descriptions.Item>
              {fx.cancellation.creditedBackETB && (
                <Descriptions.Item label="Credited back (ETB)">{money(fx.cancellation.creditedBackETB, 'ETB')}</Descriptions.Item>
              )}
            </Descriptions>
          )}
        </Card>
      )}

      {/* ── Follow-up log ── */}
      {order.lcId || order.permitId ? (
        <Card size="small" title="15-day LC/CAD validity follow-up log">
          <Typography.Text type="secondary">Manage in Permit / LC tab.</Typography.Text>
        </Card>
      ) : null}

      {/* ── Modals ── */}
      <Modal title="Submit FX request" open={modal === 'newFx'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await fxForm.validateFields();
            await run(() => createFxRequest(order.id, vals.bankId as string, roleLabel));
          }}>Submit</Button>,
        ]}>
        <Form form={fxForm} layout="vertical">
          <Form.Item name="bankId" label="Bank" initialValue={order.bankId} rules={[{ required: true }]}>
            <Select options={Object.values(db.banks).map((b) => ({ value: b.id, label: `${b.name} — ${b.branch}` }))} />
          </Form.Item>
          <Alert type="info" showIcon message="Liaisons will carry: FX request form (filled from the proforma), proforma, and undertaking letters (SOP §1.2)." />
        </Form>
      </Modal>

      <Modal title="Record FX approval" open={modal === 'fxApproval'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await approvalForm.validateFields();
            await run(() => recordFxApproval(order.id, vals.ref as string, vals.date as string, roleLabel));
          }}>Save</Button>,
        ]}>
        <Form form={approvalForm} layout="vertical">
          <Form.Item name="ref" label="Approval reference" rules={[{ required: true }]}>
            <Input placeholder="e.g. WGB/26/6857/FC1" />
          </Form.Item>
          <Form.Item name="date" label="Approval date (bank confirmation date)" rules={[{ required: true }]}>
            <Input type="date" />
          </Form.Item>
          <Alert type="info" showIcon message="The 15-day allocation window starts from this date (WF 2.3)." />
        </Form>
      </Modal>

      <Modal title="Register FX approval on ESW" open={modal === 'esw'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await eswForm.validateFields();
            await run(() => registerEsw(order.id, vals.ref as string, roleLabel));
          }}>Register</Button>,
        ]}>
        <Form form={eswForm} layout="vertical">
          <Form.Item name="ref" label="ESW registration ref" rules={[{ required: true }]}>
            <Input placeholder="e.g. ESW-TIN/26/621" />
          </Form.Item>
          <Alert type="info" showIcon message="Attach: proforma, license copy, TIN copy (SOP §1.6). Must be done inside the 15-day window." />
        </Form>
      </Modal>

      <Modal title="Margin request decision" open={modal === 'margin'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await marginForm.validateFields();
            await run(() => updateMarginRequest(order.id, {
              needed: vals.needed as boolean,
              letterRef: vals.letterRef as string,
              supplierName: vals.supplierName as string,
              invoiceValueUSD: vals.invoiceValueUSD as number,
              status: vals.status as 'requested' | 'approved' | 'rejected',
            }, roleLabel));
          }}>Save</Button>,
        ]}>
        <Form form={marginForm} layout="vertical">
          <Form.Item name="needed" label="Margin request needed?" rules={[{ required: true }]}>
            <Select options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(p, c) => p.needed !== c.needed}>
            {({ getFieldValue }) => getFieldValue('needed') && (
              <>
                <Form.Item name="letterRef" label="Letter reference"><Input placeholder="e.g. MRG-26-009" /></Form.Item>
                <Form.Item name="supplierName" label="Supplier name (required in letter — SOP §1.3)"><Input /></Form.Item>
                <Form.Item name="invoiceValueUSD" label="Invoice value (USD)"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
                <Form.Item name="status" label="Status">
                  <Select options={['requested', 'approved', 'rejected'].map((v) => ({ value: v, label: v }))} />
                </Form.Item>
              </>
            )}
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Request balance cancellation" open={modal === 'cancel'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" danger loading={saving} onClick={async () => {
            const vals = await cancelForm.validateFields();
            await run(() => recordFxCancellation(order.id, {
              reason: vals.reason as string,
              supplierConfirmationRef: vals.supplierConfirmationRef as string,
              creditedBackETB: order.paymentTerm === PaymentTerm.CAD ? vals.creditedBackETB as number : undefined,
              returnedToAccount: order.paymentTerm === PaymentTerm.TT,
            }, roleLabel));
          }}>Submit</Button>,
        ]}>
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message="Only when: shipped < proforma AND supplier has confirmed no further shipment." />
        <Form form={cancelForm} layout="vertical">
          <Form.Item name="reason" label="Reason" rules={[{ required: true }]}><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="supplierConfirmationRef" label="Supplier confirmation reference (email/letter ref)" rules={[{ required: true }]}><Input /></Form.Item>
          {order.paymentTerm === PaymentTerm.CAD && (
            <Form.Item name="creditedBackETB" label="Amount credited back (ETB)"><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default BankFxTab;
