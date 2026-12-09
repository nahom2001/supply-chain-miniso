import React, { useEffect, useState } from 'react';
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Col,
  Form,
  Input,
  Modal,
  Row,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getOrder,
  getShipment,
  getVerificationMatrix,
  approveVerification,
  requestRevision,
  markRevisionResolved,
  recordSettlementDecision,
  listActivity,
  advanceShipment,
  type VerificationMatrix,
} from '../services';
import type { ActivityEntry, ImportOrder, Shipment } from '../domain/types';
import { DiscrepancyStatus, Role, ShipmentStatus } from '../domain/enums';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import { money } from '../utils/format';
import StatusTag from '../components/StatusTag';
import ActivityTimeline from '../components/ActivityTimeline';
import type { ColumnType } from 'antd/es/table';
import type { MatrixRow, MatchResult } from '../domain/verification';

const resultIcon = (r: MatchResult) => {
  switch (r) {
    case 'pass': return <CheckCircleOutlined style={{ color: '#52c41a' }} />;
    case 'fail': return <CloseCircleOutlined style={{ color: '#cf1322' }} />;
    case 'warn': return <ExclamationCircleOutlined style={{ color: '#faad14' }} />;
    case 'info': return <InfoCircleOutlined style={{ color: '#1677ff' }} />;
    default: return <ExclamationCircleOutlined style={{ color: '#d9d9d9' }} />;
  }
};

const resultTag = (r: MatchResult) => {
  const map: Record<MatchResult, { color: string; label: string }> = {
    pass: { color: 'success', label: 'Pass' },
    fail: { color: 'error', label: 'Fail' },
    warn: { color: 'warning', label: 'Warn' },
    info: { color: 'processing', label: 'Info' },
    missing: { color: 'default', label: 'Missing' },
  };
  const { color, label } = map[r];
  return <Tag color={color}>{label}</Tag>;
};

const DocumentVerificationPage: React.FC = () => {
  const { orderId, shipmentId } = useParams<{ orderId: string; shipmentId: string }>();
  const [order, setOrder] = useState<ImportOrder | null>(null);
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [matrix, setMatrix] = useState<VerificationMatrix | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const { role, roleLabel } = useRole();
  const db = useScmDb();
  const { message } = AntApp.useApp();
  const navigate = useNavigate();

  const [approveForm] = Form.useForm();
  const [revisionForm] = Form.useForm();
  const [settleForm] = Form.useForm();
  const [approveModal, setApproveModal] = useState(false);
  const [revisionModal, setRevisionModal] = useState(false);
  const [settleModal, setSettleModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const refresh = () => {
    if (!orderId || !shipmentId) return;
    setLoading(true);
    Promise.all([
      getOrder(orderId),
      getShipment(shipmentId),
      getVerificationMatrix(orderId, shipmentId),
      listActivity('shipment', shipmentId),
    ]).then(([o, s, m, a]) => {
      if (o) setOrder(o);
      if (s) setShipment(s);
      if (m) setMatrix(m);
      setActivity(a);
      setLoading(false);
    });
  };

  useEffect(refresh, [orderId, shipmentId, db]);

  if (!order || !shipment || loading) {
    return <div style={{ padding: 24 }}><Typography.Text>Loading…</Typography.Text></div>;
  }

  const permit = order.permitId ? db.bankPermits[order.permitId] : undefined;
  const isHigherMgmt = role === Role.HigherManagement;
  const canRevise = [Role.OperationsManager, Role.ImportManager, Role.HigherManagement].includes(role);
  const isImport = role === Role.ImportManager;

  const isVerificationPending = shipment.status === ShipmentStatus.VerificationPending || shipment.status === ShipmentStatus.RevisionRequested;
  const isApproved = shipment.status === ShipmentStatus.VerificationApproved;
  const isSettleDecisionPending = shipment.status === ShipmentStatus.SettlementDecisionPending;

  const openDiscrepancies = shipment.discrepancies.filter(d =>
    d.status === DiscrepancyStatus.Open || d.status === DiscrepancyStatus.RevisionRequested
  );
  const hasOpenFails = matrix?.hasOpenFails ?? false;

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); refresh(); }
    else message.error(res.message);
  };

  const tableColumns: ColumnType<MatrixRow>[] = [
    {
      title: 'Result', dataIndex: 'result', width: 80,
      render: (r: MatchResult) => <Space>{resultIcon(r)}{resultTag(r)}</Space>,
      filters: [
        { text: 'Fail', value: 'fail' }, { text: 'Warn', value: 'warn' },
        { text: 'Pass', value: 'pass' }, { text: 'Info', value: 'info' },
      ],
      onFilter: (v: React.Key | boolean, r: MatrixRow) => r.result === v,
    },
    { title: 'Field', dataIndex: 'field', width: 240 },
    { title: 'Expected (proforma / permit)', dataIndex: 'expected', ellipsis: true,
      render: (v: string) => <Typography.Text style={{ fontSize: 12 }}>{v}</Typography.Text> },
    { title: 'Actual (supplier docs)', dataIndex: 'actual', ellipsis: true,
      render: (v: string, r: MatrixRow) => (
        <Space direction="vertical" size={0}>
          <Typography.Text style={{ fontSize: 12, color: r.result === 'fail' ? '#cf1322' : r.result === 'warn' ? '#d46b08' : undefined }}>
            {v}
          </Typography.Text>
          {r.sourceDoc && <Tag style={{ fontSize: 10 }}>{r.sourceDoc}</Tag>}
        </Space>
      ) },
    { title: 'Note', dataIndex: 'note', ellipsis: true,
      render: (v?: string) => v ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{v}</Typography.Text> : null },
  ];

  return (
    <div>
      {/* Header */}
      <Space align="baseline" style={{ marginBottom: 16 }}>
        <Button type="link" onClick={() => navigate(`/scm/orders/${orderId}`)}>← {order.reference}</Button>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Document Verification — {shipment.invoiceNo}
        </Typography.Title>
        <StatusTag status={shipment.status} />
      </Space>

      {/* KPI summary */}
      <Row gutter={12} style={{ marginBottom: 16 }}>
        <Col span={4}>
          <Card size="small" style={{ borderColor: matrix?.failCount ? '#ff4d4f' : undefined }}>
            <div className="kpi-label">Fails</div>
            <div className="kpi-value" style={{ color: matrix?.failCount ? '#cf1322' : '#52c41a' }}>
              {matrix?.failCount ?? 0}
            </div>
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small" style={{ borderColor: matrix?.warnCount ? '#faad14' : undefined }}>
            <div className="kpi-label">Warns</div>
            <div className="kpi-value" style={{ color: matrix?.warnCount ? '#d46b08' : '#888' }}>
              {matrix?.warnCount ?? 0}
            </div>
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <div className="kpi-label">Pass</div>
            <div className="kpi-value" style={{ color: '#52c41a' }}>
              {(matrix?.rows.filter(r => r.result === 'pass').length) ?? 0}
            </div>
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <div className="kpi-label">Total checks</div>
            <div className="kpi-value">{matrix?.rows.length ?? 0}</div>
          </Card>
        </Col>
        <Col span={8}>
          <Card size="small">
            <div className="kpi-label">Shipment value</div>
            <div className="kpi-value">{money(shipment.lines.reduce((s, l) => s + l.qty * l.unitPriceUSD, 0))}</div>
            {permit && (
              <div style={{ fontSize: 11, color: '#888' }}>
                Permit: {money(permit.amounts.fcyUSD)} (line-scoped)
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {/* Approval status bar */}
      {isVerificationPending && (
        <Alert
          type={hasOpenFails ? 'error' : 'warning'}
          showIcon
          style={{ marginBottom: 12 }}
          message={
            hasOpenFails
              ? `${matrix?.failCount} Fail item(s) are open. Approval is blocked unless a reason is recorded [Proposed].`
              : matrix?.warnCount
              ? `${matrix?.warnCount} Warn item(s) — review before approving.`
              : 'All checks pass. Ready for management approval.'
          }
          action={
            <Space>
              {canRevise && (
                <Button size="small" danger onClick={() => { revisionForm.resetFields(); setRevisionModal(true); }}>
                  Request revision
                </Button>
              )}
              {isHigherMgmt && (
                <Button size="small" type="primary" icon={<SafetyOutlined />}
                  onClick={() => { approveForm.resetFields(); setApproveModal(true); }}>
                  Approve
                </Button>
              )}
            </Space>
          }
        />
      )}

      {isApproved && !isSettleDecisionPending && (
        <Alert type="success" showIcon style={{ marginBottom: 12 }}
          message="Verification approved."
          action={
            isImport ? (
              <Button size="small" type="primary"
                onClick={() => run(() => advanceShipment(shipmentId!, ShipmentStatus.SettlementDecisionPending, roleLabel))}>
                Make settlement decision
              </Button>
            ) : null
          }
        />
      )}

      {isSettleDecisionPending && isImport && (
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Settlement decision pending (SOP §2.7) — Import Manager decides whether to settle immediately."
          action={
            <Button size="small" type="primary" onClick={() => { settleForm.resetFields(); setSettleModal(true); }}>
              Record settlement decision
            </Button>
          }
        />
      )}

      {/* Three-way matrix table */}
      <Card size="small" title="Three-way verification matrix — supplier documents vs proforma vs bank permit"
        style={{ marginBottom: 16 }}>
        {matrix ? (
          <Table
            size="small"
            dataSource={matrix.rows}
            rowKey="code"
            columns={tableColumns}
            pagination={false}
            scroll={{ x: 900 }}
            rowClassName={(r: MatrixRow) => r.result === 'fail' ? 'ant-table-row-danger' : ''}
          />
        ) : (
          <Typography.Text type="secondary">
            Documents not yet attached. Upload documents in the Shipments tab first.
          </Typography.Text>
        )}
      </Card>

      {/* Seeded discrepancies from the store */}
      {openDiscrepancies.length > 0 && (
        <Card size="small" title="Open discrepancies" style={{ marginBottom: 16 }}>
          <Table
            size="small"
            pagination={false}
            dataSource={openDiscrepancies}
            rowKey="id"
            columns={[
              { title: 'Code', dataIndex: 'code', width: 200, render: (v: string) => <Typography.Text code style={{ fontSize: 11 }}>{v}</Typography.Text> },
              { title: 'Severity', dataIndex: 'severity', width: 80, render: (v: string) => <StatusTag status={v} /> },
              { title: 'Status', dataIndex: 'status', width: 100, render: (v: string) => <StatusTag status={v} /> },
              { title: 'Field', dataIndex: 'field' },
              { title: 'Expected', dataIndex: 'expected', ellipsis: true },
              { title: 'Actual', dataIndex: 'actual', ellipsis: true },
              { title: 'Note', dataIndex: 'reason', ellipsis: true, render: (v?: string) => v ? <Typography.Text type="secondary" style={{ fontSize: 11 }}>{v}</Typography.Text> : null },
              {
                title: 'Actions', width: 160,
                render: (_: unknown, r) => (
                  <Space>
                    {canRevise && r.status === DiscrepancyStatus.Open && (
                      <Button size="small"
                        onClick={() => run(() => markRevisionResolved(shipmentId!, r.id, 'accepted_with_reason', 'Acknowledged', roleLabel))}>
                        Accept
                      </Button>
                    )}
                    {canRevise && (
                      <Button size="small" type="primary"
                        onClick={() => run(() => markRevisionResolved(shipmentId!, r.id, 'resolved', undefined, roleLabel))}>
                        Resolve
                      </Button>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* Activity */}
      <Card size="small" title="Activity">
        <ActivityTimeline entries={activity} />
      </Card>

      {/* Approve modal */}
      <Modal title="Approve document verification" open={approveModal} onCancel={() => setApproveModal(false)}
        footer={[
          <Button key="c" onClick={() => setApproveModal(false)}>Cancel</Button>,
          <Button key="s" type="primary" icon={<SafetyOutlined />} loading={saving} onClick={async () => {
            const vals = await approveForm.validateFields();
            const override = vals.overrideReason as string | undefined;
            if (hasOpenFails && !override) {
              message.error('Record a reason to approve with open Fail items [Proposed].');
              return;
            }
            await run(() => approveVerification(orderId!, shipmentId!, roleLabel, override, roleLabel));
            setApproveModal(false);
          }}>Approve</Button>,
        ]}>
        <Form form={approveForm} layout="vertical">
          {hasOpenFails && (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }}
              message={`${matrix?.failCount} Fail item(s) are open. Record a reason to override [Proposed, SCM_CONFIG.APPROVE_WITH_FAIL_REASON].`} />
          )}
          <Form.Item name="overrideReason" label={hasOpenFails ? 'Override reason (required)' : 'Comment (optional)'}
            rules={hasOpenFails ? [{ required: true }] : []}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Request revision modal */}
      <Modal title="Request revision from supplier" open={revisionModal} onCancel={() => setRevisionModal(false)}
        footer={[
          <Button key="c" onClick={() => setRevisionModal(false)}>Cancel</Button>,
          <Button key="s" type="primary" danger loading={saving} onClick={async () => {
            const vals = await revisionForm.validateFields();
            const items = (vals.items as string).split('\n').map((s: string) => s.trim()).filter(Boolean);
            await run(() => requestRevision(shipmentId!, vals.reason as string, items, roleLabel));
            setRevisionModal(false);
          }}>Submit</Button>,
        ]}>
        <Form form={revisionForm} layout="vertical">
          <Form.Item name="reason" label="Overall reason" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="items" label="Specific items to correct (one per line)" rules={[{ required: true }]}>
            <Input.TextArea rows={4} placeholder="e.g. Correct carton total in words&#10;Correct unit price on line 1" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Settlement decision modal */}
      <Modal title="Settlement decision (SOP §2.7)" open={settleModal} onCancel={() => setSettleModal(false)}
        footer={[
          <Button key="c" onClick={() => setSettleModal(false)}>Cancel</Button>,
          <Button key="n" onClick={async () => {
            const vals = await settleForm.validateFields();
            void vals;
            await run(() => recordSettlementDecision(shipmentId!, false, roleLabel, roleLabel));
            setSettleModal(false);
          }}>Defer settlement</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const vals = await settleForm.validateFields();
            void vals;
            await run(() => recordSettlementDecision(shipmentId!, true, roleLabel, roleLabel));
            setSettleModal(false);
          }}>Settle now</Button>,
        ]}>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="If settled immediately: liaison takes the manual signed & stamped permit to the bank; the bank settles and the original documents are collected (SOP §2.7)." />
        <Form form={settleForm} layout="vertical">
          <Form.Item name="note" label="Notes"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default DocumentVerificationPage;
