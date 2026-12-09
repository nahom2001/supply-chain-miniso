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
  Table,
  Tag,
  Typography,
} from 'antd';
import { FileProtectOutlined, PlusOutlined } from '@ant-design/icons';
import { useScmDb } from '../../hooks/useScmDb';
import { useRole } from '../../hooks/useRole';
import {
  createInsuranceRequest,
  recordInsuranceApproval,
  requestPartialShipmentLetter,
} from '../../services';
import type { ImportOrder } from '../../domain/types';
import { Role } from '../../domain/enums';
import { formatDate } from '../../utils/dates';
import { money } from '../../utils/format';
import { insuranceSumInsured } from '../../domain/derived';
import { Abbr } from '../../components/AbbreviationTooltip';

interface Props { order: ImportOrder; onRefresh: () => void; }

const InsuranceTab: React.FC<Props> = ({ order, onRefresh }) => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const [reqForm] = Form.useForm();
  const [approvalForm] = Form.useForm();
  const [partialForm] = Form.useForm();
  const [modal, setModal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const ins = order.insurancePolicyId ? db.insurancePolicies[order.insurancePolicyId] : undefined;
  const isOps = role === Role.OperationsManager;
  const fxRequested = !!db.fxAllocations[order.fxAllocationId ?? ''];
  const canRequest = fxRequested && !ins; // SOP §1.7: submit while FX approval pending (parallel)

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); setModal(null); onRefresh(); }
    else message.error(res.message);
  };

  const sumInsured = ins ? insuranceSumInsured(ins.etbEquivalent, ins.contingencyPct) : undefined;

  return (
    <div>
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col span={6}><Card size="small"><div className="kpi-label">Status</div><div className="kpi-value"><Tag color={ins?.policyNo ? 'green' : 'orange'}>{ins?.policyNo ? 'Approved' : ins ? 'Requested' : 'Not started'}</Tag></div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Policy No.</div><div className="kpi-value" style={{ fontFamily: 'monospace' }}>{ins?.policyNo || '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Premium (ETB)</div><div className="kpi-value">{ins ? money(ins.premiumETB, 'ETB') : '—'}</div></Card></Col>
        <Col span={6}><Card size="small"><div className="kpi-label">Sum insured (ETB)</div><div className="kpi-value">{sumInsured ? money(sumInsured, 'ETB') : '—'}</div></Card></Col>
      </Row>

      {!fxRequested && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message={<>Submit the FX request first. Insurance can then be submitted in parallel while <Abbr k="FX">FX</Abbr> approval is pending (SOP §1.7).</>} />
      )}

      <Card
        size="small"
        title={<><FileProtectOutlined /> Marine cargo insurance</>}
        style={{ marginBottom: 12 }}
        extra={
          canRequest && isOps && (
            <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setModal('request')}>
              Submit insurance request
            </Button>
          )
        }
      >
        {ins ? (
          <Descriptions bordered size="small" column={3}>
            <Descriptions.Item label="Request ref">{ins.requestRef}</Descriptions.Item>
            <Descriptions.Item label="Request date">{formatDate(ins.requestDate)}</Descriptions.Item>
            <Descriptions.Item label="Insurer">{db.insurers[ins.insurerId]?.name ?? ins.insurerId}</Descriptions.Item>
            {ins.policyNo && (
              <>
                <Descriptions.Item label="Policy No.">{ins.policyNo}</Descriptions.Item>
                <Descriptions.Item label="Policy date">{formatDate(ins.policyDate)}</Descriptions.Item>
                <Descriptions.Item label="Rate">{ins.rateETBPerUSD.toFixed(4)} ETB/USD</Descriptions.Item>
                <Descriptions.Item label="ETB equivalent">{money(ins.etbEquivalent, 'ETB')}</Descriptions.Item>
                <Descriptions.Item label="Contingency">{ins.contingencyPct}%</Descriptions.Item>
                <Descriptions.Item label="Sum insured">{money(sumInsured, 'ETB')}</Descriptions.Item>
                <Descriptions.Item label="Premium (ETB)">{money(ins.premiumETB, 'ETB')}</Descriptions.Item>
                {ins.premiumReceipt && (
                  <>
                    <Descriptions.Item label="Receipt No.">{ins.premiumReceipt.no}</Descriptions.Item>
                    <Descriptions.Item label="Paid">{formatDate(ins.premiumReceipt.paidDate)}</Descriptions.Item>
                  </>
                )}
                <Descriptions.Item label="Covered lines" span={3}>
                  {ins.coveredLineIds.map((lid) => {
                    const line = order.proforma.lines.find((l) => l.id === lid);
                    return line ? <Tag key={lid}>Line {line.lineNo}: {line.description.slice(0, 30)}</Tag> : null;
                  })}
                </Descriptions.Item>
              </>
            )}
          </Descriptions>
        ) : (
          <Typography.Text type="secondary">No insurance request yet.</Typography.Text>
        )}

        {ins && !ins.policyNo && isOps && (
          <div style={{ marginTop: 12 }}>
            <Button size="small" onClick={() => setModal('approval')}>Record approval / policy details</Button>
          </div>
        )}
      </Card>

      {/* Partial shipment letters */}
      {ins && order.shipmentIds.length > 0 && (
        <Card
          size="small"
          title="Partial shipment letters"
          style={{ marginBottom: 12 }}
          extra={
            isOps && (
              <Button size="small" icon={<PlusOutlined />} onClick={() => setModal('partial')}>
                Request partial shipment letter
              </Button>
            )
          }
        >
          {ins.partialShipmentLetters.length === 0 ? (
            <Typography.Text type="secondary">None requested yet.</Typography.Text>
          ) : (
            <Table
              size="small"
              pagination={false}
              dataSource={ins.partialShipmentLetters}
              rowKey={(r) => r.shipmentId}
              columns={[
                { title: 'Shipment', dataIndex: 'shipmentId', render: (v: string) => db.shipments[v]?.invoiceNo ?? v },
                { title: 'CI ref', dataIndex: 'commercialInvoiceRef' },
                { title: 'Requested', dataIndex: 'requestDate', render: (v: string) => formatDate(v) },
                { title: 'Policy', dataIndex: 'policyNo' },
                { title: 'Issued', dataIndex: 'issuedDate', render: (v?: string) => v ? formatDate(v) : <Tag color="orange">Pending</Tag> },
              ]}
            />
          )}
        </Card>
      )}

      {/* Insurance timing note */}
      <Alert
        type="info"
        showIcon
        message={<>Insurance note (SOP §1.7): The approved insurance policy must be attached when the bank import permit is requested. Without it the permit request is blocked.</>}
      />

      {/* Modals */}
      <Modal title="Submit insurance request on ESW" open={modal === 'request'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await reqForm.validateFields();
            await run(() => createInsuranceRequest({
              orderId: order.id,
              insurerId: vals.insurerId as string,
              requestRef: vals.requestRef as string,
              coveredLineIds: vals.coveredLineIds as string[],
              rateETBPerUSD: vals.rateETBPerUSD as number,
              etbEquivalent: vals.etbEquivalent as number,
              contingencyPct: vals.contingencyPct as number ?? 10,
            }, roleLabel));
          }}>Submit</Button>,
        ]}>
        <Form form={reqForm} layout="vertical" initialValues={{ contingencyPct: 10, coveredLineIds: order.proforma.lines.map((l) => l.id) }}>
          <Form.Item name="requestRef" label="Request reference" rules={[{ required: true }]}><Input placeholder="e.g. GISC/26/XXXX-MCREQ" /></Form.Item>
          <Form.Item name="insurerId" label="Insurer" rules={[{ required: true }]}>
            <Select options={Object.values(db.insurers).map((i) => ({ value: i.id, label: `${i.name}${i.branch ? ` — ${i.branch}` : ''}` }))} />
          </Form.Item>
          <Form.Item name="coveredLineIds" label="Covered lines">
            <Select mode="multiple" options={order.proforma.lines.map((l) => ({ value: l.id, label: `Line ${l.lineNo}: ${l.description.slice(0, 40)}` }))} />
          </Form.Item>
          <Form.Item name="rateETBPerUSD" label="Rate (ETB/USD)" rules={[{ required: true }]}><InputNumber min={0} precision={4} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="etbEquivalent" label="ETB equivalent" rules={[{ required: true }]}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="contingencyPct" label="Contingency (%)"><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item>
          <Alert type="info" showIcon message="Attach: proforma, license copy, TIN copy (SOP §1.7). Submit while FX approval is still pending." />
        </Form>
      </Modal>

      <Modal title="Record insurance approval / policy" open={modal === 'approval'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await approvalForm.validateFields();
            await run(() => recordInsuranceApproval(order.id, {
              policyNo: vals.policyNo as string,
              policyDate: vals.policyDate as string,
              premiumETB: vals.premiumETB as number,
              receiptNo: vals.receiptNo as string,
              billNo: vals.billNo as string,
            }, roleLabel));
          }}>Save</Button>,
        ]}>
        <Form form={approvalForm} layout="vertical">
          <Form.Item name="policyNo" label="Policy No." rules={[{ required: true }]}><Input placeholder="e.g. GISC/26/1496" /></Form.Item>
          <Form.Item name="policyDate" label="Policy date" rules={[{ required: true }]}><Input type="date" /></Form.Item>
          <Form.Item name="premiumETB" label="Premium (ETB)" rules={[{ required: true }]}><InputNumber min={0} precision={2} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="receiptNo" label="Receipt No."><Input /></Form.Item>
          <Form.Item name="billNo" label="Bill No."><Input /></Form.Item>
          <Alert type="info" showIcon message="Once recorded, the policy is available to attach to the bank permit request (SOP §1.8)." />
        </Form>
      </Modal>

      <Modal title="Request partial shipment letter" open={modal === 'partial'} onCancel={() => setModal(null)}
        footer={[
          <Button key="c" onClick={() => setModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await partialForm.validateFields();
            await run(() => requestPartialShipmentLetter(order.id, vals.shipmentId as string, vals.commercialInvoiceRef as string, roleLabel));
          }}>Submit</Button>,
        ]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Liaison types a manual permit and sends the policy number + scanned CI via Telegram to the insurance team (SOP §2.6)." />
        <Form form={partialForm} layout="vertical">
          <Form.Item name="shipmentId" label="Shipment" rules={[{ required: true }]}>
            <Select options={order.shipmentIds.map((sid) => ({ value: sid, label: db.shipments[sid]?.invoiceNo ?? sid }))} />
          </Form.Item>
          <Form.Item name="commercialInvoiceRef" label="Commercial invoice reference" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default InsuranceTab;
