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
  Row,
  Select,
  Space,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  FileProtectOutlined,
  PlusOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { useScmDb } from '../../hooks/useScmDb';
import { useRole } from '../../hooks/useRole';
import {
  createPermitRequest,
  recordPermitApproval,
  createLc,
  recordLcBeneficiaryFeedback,
  sendLcCorrections,
  recordFinalLc,
  sendFinalLcToBeneficiary,
  confirmLcOriginalReceived,
  checkLcValidity,
  performOrderTransition,
} from '../../services';
import type { ImportOrder } from '../../domain/types';
import { OrderStage, PaymentTerm, Role } from '../../domain/enums';
import { formatDate } from '../../utils/dates';
import { money } from '../../utils/format';
import { daysBetween } from '../../domain/derived';
import { C } from '../../theme/tokens';

interface Props { order: ImportOrder; onRefresh: () => void; }

/** Returns true if lc/cad validity has an overdue follow-up */
function hasOverdueFollowup(today: string, dueDate: string): boolean {
  return daysBetween(today, dueDate) < 0;
}

const PermitLcTab: React.FC<Props> = ({ order, onRefresh }) => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const [permitReqForm] = Form.useForm();
  const [permitApprForm] = Form.useForm();
  const [lcForm] = Form.useForm();
  const [feedbackForm] = Form.useForm();
  const [finalForm] = Form.useForm();
  const [modal, setModal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const permit = order.permitId ? db.bankPermits[order.permitId] : undefined;
  const lc = order.lcId ? db.lettersOfCredit[order.lcId] : undefined;
  const isOps = role === Role.OperationsManager;
  const isLiaison = role === Role.Liaison;
  const hasInsurance = !!order.insurancePolicyId && !!db.insurancePolicies[order.insurancePolicyId]?.policyNo;
  const fxApproved = !!db.fxAllocations[order.fxAllocationId ?? '']?.approval;
  const fxRegistered = !!db.fxAllocations[order.fxAllocationId ?? '']?.eswRegistration;
  const dualGatePassed = fxApproved && fxRegistered && hasInsurance;

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); setModal(null); onRefresh(); }
    else message.error(res.message);
  };

  // Check overdue follow-ups
  const overdueFollowups = lc?.followUpLog.filter((e) => !e.checked && hasOverdueFollowup(db.demoToday, e.dueDate)) ?? [];

  // LC application form requirement (GAP-21)
  const lcAppFormRequired = order.paymentTerm === PaymentTerm.LC;
  const lcAppFormNote = lcAppFormRequired
    ? 'LC application form: required (LC order)'
    : 'LC application form: optional / N/A for CAD (see GAP-21 — confirm with Operations Manager)';

  return (
    <div>
      {/* KPIs */}
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col span={6}><Card size="small"><div className="kpi-label">Payment term</div><div className="kpi-value"><Tag>{order.paymentTerm}</Tag></div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Permit No.</div><div className="kpi-value" style={{ fontFamily: 'monospace' }}>{permit?.permitNo || '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Permit valid until</div><div className="kpi-value">{permit?.validUntil ? formatDate(permit.validUntil) : '—'}</div></Card></Col>
        <Col span={6}><Card size="small">
          <div className="kpi-label">LC ref</div>
          <div className="kpi-value" style={{ fontFamily: 'monospace' }}>{lc?.finalRef ?? lc?.draftRef ?? '—'}</div>
        </Card></Col>
      </Row>

      {/* Dual-gate status */}
      {!dualGatePassed && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message="Permit request requires: FX approved + FX registered on ESW + approved insurance (dual gate, WF 2.5 / SOP §1.8)."
          description={
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              <li>FX approved: {fxApproved ? '✓' : '✗ — record FX approval in Bank & FX tab'}</li>
              <li>FX registered on ESW: {fxRegistered ? '✓' : '✗ — register in Bank & FX tab'}</li>
              <li>Insurance approved: {hasInsurance ? '✓' : '✗ — record policy in Insurance tab'}</li>
            </ul>
          }
        />
      )}

      {overdueFollowups.length > 0 && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }}
          message={`${overdueFollowups.length} overdue LC/CAD validity follow-up(s) — check and log immediately (WF 3).`} />
      )}

      {/* Bank permit section */}
      <Card
        size="small"
        title={<><FileProtectOutlined /> Bank import permit</>}
        style={{ marginBottom: 12 }}
        extra={
          dualGatePassed && !permit && isOps && (
            <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setModal('permitReq')}>
              Submit permit request
            </Button>
          )
        }
      >
        {/* GAP-21 LC application form note */}
        <Alert
          type={lcAppFormRequired ? 'info' : 'warning'}
          showIcon
          style={{ marginBottom: 8 }}
          message={lcAppFormNote}
        />

        {permit ? (
          <>
            <Descriptions bordered size="small" column={3}>
              <Descriptions.Item label="Permit No.">{permit.permitNo || '(pending)'}</Descriptions.Item>
              <Descriptions.Item label="Application No.">{permit.appNo}</Descriptions.Item>
              <Descriptions.Item label="Approval No.">{permit.approvalNo || '—'}</Descriptions.Item>
              <Descriptions.Item label="Authorized">{formatDate(permit.authorizedDate)}</Descriptions.Item>
              <Descriptions.Item label="Valid until">{formatDate(permit.validUntil)}</Descriptions.Item>
              <Descriptions.Item label="PO ref">{permit.poRef?.no ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Amount (USD)">{money(permit.amounts.fcyUSD)}</Descriptions.Item>
              <Descriptions.Item label="ETB (header)">
                <Tooltip title="Permit header ETB — may differ from line total (seeded discrepancy a)">
                  {money(permit.amounts.etbEquivalentHeader, 'ETB')}
                </Tooltip>
              </Descriptions.Item>
              <Descriptions.Item label="ETB (line total)">
                {money(permit.amounts.etbLineTotal, 'ETB')}
                {Math.abs(permit.amounts.etbEquivalentHeader - permit.amounts.etbLineTotal) > 0.01 && (
                  <Tag color="orange" style={{ marginLeft: 4 }}>Δ {money(Math.abs(permit.amounts.etbEquivalentHeader - permit.amounts.etbLineTotal), 'ETB')}</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Covered lines" span={3}>
                {permit.coveredLineIds.map((lid) => {
                  const line = order.proforma.lines.find((l) => l.id === lid);
                  return line ? <Tag key={lid}>Line {line.lineNo}</Tag> : null;
                })}
              </Descriptions.Item>
              {permit.sentToSupplier && (
                <Descriptions.Item label="Sent to supplier" span={3}>
                  {formatDate(permit.sentToSupplier.date)} {permit.sentToSupplier.confirmedBy && `· ${permit.sentToSupplier.confirmedBy}`}
                </Descriptions.Item>
              )}
            </Descriptions>
            {!permit.permitNo && isOps && (
              <div style={{ marginTop: 12 }}>
                <Button size="small" icon={<EditOutlined />} onClick={() => setModal('permitAppr')}>Record permit approval</Button>
              </div>
            )}
            {permit.permitNo && order.paymentTerm === PaymentTerm.CAD && !permit.sentToSupplier && (isOps || isLiaison) && (
              <div style={{ marginTop: 12 }}>
                <Button size="small" type="primary" icon={<SendOutlined />}
                  onClick={() => run(() => performOrderTransition(order.id, OrderStage.CadPermitSent, role, roleLabel))}>
                  Send permit to supplier (CAD)
                </Button>
              </div>
            )}
          </>
        ) : (
          <Typography.Text type="secondary">No bank import permit yet.</Typography.Text>
        )}
      </Card>

      {/* LC cycle */}
      {order.paymentTerm === PaymentTerm.LC && (
        <Card size="small" title="Letter of Credit cycle" style={{ marginBottom: 12 }}>
          {!lc && permit?.permitNo && isOps && (
            <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setModal('lcDraft')}>
              Request draft LC from bank
            </Button>
          )}
          {!permit?.permitNo && !lc && (
            <Typography.Text type="secondary">Permit must be approved before requesting the LC.</Typography.Text>
          )}
          {lc && (
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {/* LC status steps */}
              <Timeline
                items={[
                  { color: lc.draftRef ? 'green' : 'gray', children: <>Draft LC from bank {lc.draftRef ? <Tag color="green">{lc.draftRef}</Tag> : ''} {lc.draftDate ? `· ${formatDate(lc.draftDate)}` : ''}</> },
                  { color: lc.beneficiaryReview?.received ? 'green' : 'gray', children: <>Sent to beneficiary for review{lc.beneficiaryReview?.received ? <Tag color="green" style={{ marginLeft: 6 }}>Received</Tag> : <Tag>Pending</Tag>}{lc.beneficiaryReview?.comments?.length ? <ul style={{ margin: '4px 0 0 16px', fontSize: 12 }}>{lc.beneficiaryReview.comments.map((c, i) => <li key={i}>{c}</li>)}</ul> : null}</> },
                  { color: lc.corrections?.sentDate ? 'green' : 'gray', children: <>Corrections sent to bank (on copy, via Liaison){lc.corrections?.sentDate ? ` · ${formatDate(lc.corrections.sentDate)}` : ''}</> },
                  { color: lc.finalRef ? 'green' : 'gray', children: <>Final LC issued{lc.finalRef ? ` · ${lc.finalRef} · ${formatDate(lc.finalDate)}` : ''}</> },
                  { color: lc.sentToBeneficiaryDate ? 'green' : 'gray', children: <>Final LC sent to beneficiary{lc.sentToBeneficiaryDate ? ` · ${formatDate(lc.sentToBeneficiaryDate)}` : ''}</> },
                  { color: lc.originalReceiptConfirmed ? 'green' : 'gray', children: <>Original LC received confirmed{lc.originalReceiptConfirmed ? ' ✓' : ''}</> },
                ]}
              />

              {/* Action buttons */}
              <Space wrap>
                {!lc.beneficiaryReview?.received && isOps && (
                  <Button size="small" onClick={() => setModal('lcFeedback')}>Record beneficiary feedback</Button>
                )}
                {lc.beneficiaryReview?.received && !lc.corrections?.sentDate && isOps && (
                  <Button size="small" onClick={() => run(() => sendLcCorrections(order.id, roleLabel))}>
                    Send corrections to bank
                  </Button>
                )}
                {lc.corrections?.sentDate && !lc.finalRef && isOps && (
                  <Button size="small" onClick={() => setModal('finalLc')}>Record final LC</Button>
                )}
                {lc.finalRef && !lc.sentToBeneficiaryDate && isOps && (
                  <Button size="small" type="primary" icon={<SendOutlined />}
                    onClick={() => run(() => sendFinalLcToBeneficiary(order.id, roleLabel))}>
                    Send final LC to beneficiary
                  </Button>
                )}
                {lc.sentToBeneficiaryDate && !lc.originalReceiptConfirmed && isOps && (
                  <Button size="small" icon={<CheckCircleOutlined />}
                    onClick={() => run(() => confirmLcOriginalReceived(order.id, roleLabel))}>
                    Confirm original received
                  </Button>
                )}
              </Space>
            </Space>
          )}
        </Card>
      )}

      {/* LC/CAD validity follow-up log */}
      {lc && (
        <Card size="small" title={<><ClockCircleOutlined /> LC/CAD validity follow-up log (every 15 days, WF 3)</>} style={{ marginBottom: 12 }}>
          <Table
            size="small"
            pagination={false}
            dataSource={lc.followUpLog}
            rowKey={(_r, i) => `${i}`}
            columns={[
              { title: 'Due date', dataIndex: 'dueDate', render: (v: string) => <span style={{ color: !lc.followUpLog.find(e => e.dueDate === v)?.checked && hasOverdueFollowup(db.demoToday, v) ? C.error : undefined }}>{formatDate(v)}</span> },
              { title: 'Status', dataIndex: 'checked', render: (v: boolean) => v ? <Tag color="green">Checked</Tag> : <Tag color="orange">Pending</Tag> },
              { title: 'Checked by', dataIndex: 'checkedBy', render: (v?: string) => v ?? '—' },
              {
                title: 'Action', render: (_: unknown, r: { checked: boolean; dueDate: string }) => !r.checked && isOps ? (
                  <Button size="small" onClick={() => run(() => checkLcValidity(order.id, roleLabel, roleLabel))}>
                    Mark checked
                  </Button>
                ) : null,
              },
            ]}
          />
          {isOps && (
            <div style={{ marginTop: 8 }}>
              <Button size="small" icon={<PlusOutlined />}
                onClick={() => run(() => checkLcValidity(order.id, roleLabel, roleLabel))}>
                Log follow-up check
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Modals */}
      <Modal title="Submit bank permit request on ESW" open={modal === 'permitReq'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await permitReqForm.validateFields();
            await run(() => createPermitRequest({
              orderId: order.id,
              coveredLineIds: vals.coveredLineIds as string[],
              fcyUSD: vals.fcyUSD as number,
              etbEquivalentHeader: vals.etbEquivalentHeader as number,
            }, roleLabel));
          }}>Submit</Button>,
        ]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message={lcAppFormNote} />
        <Form form={permitReqForm} layout="vertical" initialValues={{ coveredLineIds: order.proforma.lines.map((l) => l.id) }}>
          <Form.Item name="coveredLineIds" label="Lines covered by this permit" rules={[{ required: true }]}>
            <Select mode="multiple" options={order.proforma.lines.map((l) => ({ value: l.id, label: `Line ${l.lineNo}: ${l.description.slice(0, 50)}` }))} />
          </Form.Item>
          <Form.Item name="fcyUSD" label="Foreign currency amount (USD)" rules={[{ required: true }]}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="etbEquivalentHeader" label="ETB equivalent (header)" rules={[{ required: true }]}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Alert type="info" showIcon message="Attach: proforma, undertaking forms, license copy, TIN copy, LC application form (SOP §1.8)." />
        </Form>
      </Modal>

      <Modal title="Record permit approval" open={modal === 'permitAppr'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await permitApprForm.validateFields();
            await run(() => recordPermitApproval(order.id, {
              permitNo: vals.permitNo as string,
              approvalNo: vals.approvalNo as string,
              appNo: vals.appNo as string,
              authorizedDate: vals.authorizedDate as string,
              validUntil: vals.validUntil as string,
              poRef: vals.poNo ? { no: vals.poNo as string, date: vals.poDate as string } : undefined,
            }, roleLabel));
          }}>Save</Button>,
        ]}>
        <Form form={permitApprForm} layout="vertical">
          <Form.Item name="permitNo" label="Permit No." rules={[{ required: true }]}><Input placeholder="e.g. WGBCPU01030122026" /></Form.Item>
          <Form.Item name="appNo" label="Application No." rules={[{ required: true }]}><Input placeholder="e.g. WGB/26/7043" /></Form.Item>
          <Form.Item name="approvalNo" label="Approval / FX ref"><Input placeholder="e.g. WGB/26/6857/FC1" /></Form.Item>
          <Form.Item name="authorizedDate" label="Authorized date" rules={[{ required: true }]}><Input type="date" /></Form.Item>
          <Form.Item name="validUntil" label="Valid until" rules={[{ required: true }]}><Input type="date" /></Form.Item>
          <Form.Item name="poNo" label="Purchase Order No."><Input placeholder="e.g. WGB/002/PO-00275/26" /></Form.Item>
          <Form.Item name="poDate" label="PO date"><Input type="date" /></Form.Item>
        </Form>
      </Modal>

      <Modal title="Request draft LC from bank" open={modal === 'lcDraft'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await lcForm.validateFields();
            await run(() => createLc(order.id, vals.draftRef as string, roleLabel));
          }}>Submit</Button>,
        ]}>
        <Form form={lcForm} layout="vertical">
          <Form.Item name="draftRef" label="Draft LC reference" rules={[{ required: true }]}><Input placeholder="e.g. CBE-LC-DRAFT-26-118" /></Form.Item>
          <Alert type="info" showIcon message="Once received, send to beneficiary. Wait for their corrections, then send to the bank via Liaison. Ask for the final LC one day later (SOP §1.9–1.11)." />
        </Form>
      </Modal>

      <Modal title="Record beneficiary feedback" open={modal === 'lcFeedback'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await feedbackForm.validateFields();
            const comments = (vals.comments as string).split('\n').map((s: string) => s.trim()).filter(Boolean);
            await run(() => recordLcBeneficiaryFeedback(order.id, comments, roleLabel));
          }}>Save</Button>,
        ]}>
        <Form form={feedbackForm} layout="vertical">
          <Form.Item name="comments" label="Corrections requested by beneficiary (one per line)">
            <Input.TextArea rows={4} placeholder="e.g. Correct the latest shipment date&#10;Update description of goods" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Record final LC" open={modal === 'finalLc'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await finalForm.validateFields();
            await run(() => recordFinalLc(order.id, { finalRef: vals.finalRef as string, finalDate: vals.finalDate as string }, roleLabel));
          }}>Save</Button>,
        ]}>
        <Form form={finalForm} layout="vertical">
          <Form.Item name="finalRef" label="Final LC reference" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="finalDate" label="Final LC date" rules={[{ required: true }]}><Input type="date" /></Form.Item>
          <Alert type="info" showIcon message="Ask one day after sending corrections (SOP §1.11). Then send to beneficiary and confirm original received." />
        </Form>
      </Modal>
    </div>
  );
};

export default PermitLcTab;
