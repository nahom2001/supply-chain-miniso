/**
 * Document Verification queue page — dedicated replacement for the generic fallthrough.
 */
import React from 'react';
import {Button,  Alert, Badge, Space, Table, Tag, Typography } from 'antd';
import { FileSearchOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useScmDb } from '../hooks/useScmDb';
import StatusTag from '../components/StatusTag';
import { formatDate } from '../utils/dates';
import { money } from '../utils/format';
import { shipmentValueUSD } from '../domain/derived';
import { DiscrepancyStatus, DiscrepancySeverity, ShipmentStatus } from '../domain/enums';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

const VERIFICATION_STATUSES = [
  ShipmentStatus.VerificationPending,
  ShipmentStatus.RevisionRequested,
];

const VerificationQueuePage: React.FC = () => {
  const db = useScmDb();

  const rows = Object.values(db.shipments)
    .filter(s => VERIFICATION_STATUSES.includes(s.status) || s.discrepancies.some(d => d.status === DiscrepancyStatus.Open || d.status === DiscrepancyStatus.RevisionRequested))
    .map(s => {
      const order = db.orders[s.orderId];
      const failCount = s.discrepancies.filter(d => d.severity === DiscrepancySeverity.Fail && d.status === DiscrepancyStatus.Open).length;
      const warnCount = s.discrepancies.filter(d => d.severity === DiscrepancySeverity.Warn && d.status === DiscrepancyStatus.Open).length;
      return { key: s.id, shipment: s, order, failCount, warnCount };
    });

  const pendingApproval = rows.filter(r => r.shipment.status === ShipmentStatus.VerificationPending && r.failCount === 0).length;
  const blocked = rows.filter(r => r.failCount > 0).length;

  return (
    <div>
      <PageHeader
        icon={<FileSearchOutlined />}
        title="Document Verification Queue"
        stats={[
          { label: 'In queue', value: rows.length },
          { label: 'Approval blocked', value: blocked },
          { label: 'Ready for approval', value: pendingApproval },
        ]}
      />

      {blocked > 0 && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }}
          message={`${blocked} shipment(s) have open Fail items — approval is blocked until they are resolved or accepted with a reason [Proposed].`} />
      )}

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table size="small" rowKey="key" dataSource={rows} scroll={{ x: 1000 }} pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Shipment', render: (_: unknown, r) => (
            <Link to={`/scm/orders/${r.shipment.orderId}/verification/${r.shipment.id}`}>
              {r.shipment.invoiceNo}
            </Link>
          )},
          { title: 'Order', render: (_: unknown, r) => r.order ? <Link to={`/scm/orders/${r.order.id}`}>{r.order.reference}</Link> : '—' },
          { title: 'Status', render: (_: unknown, r) => <StatusTag status={r.shipment.status} /> },
          { title: 'Fail', dataIndex: 'failCount',
            render: (v: number) => v > 0 ? <Badge count={v} style={{ backgroundColor: C.error }} /> : <Typography.Text type="secondary">0</Typography.Text> },
          { title: 'Warn', dataIndex: 'warnCount',
            render: (v: number) => v > 0 ? <Badge count={v} color="orange" /> : <Typography.Text type="secondary">0</Typography.Text> },
          { title: 'Value (USD)', render: (_: unknown, r) => money(shipmentValueUSD(r.shipment)) },
          { title: 'Loaded', render: (_: unknown, r) => formatDate(r.shipment.dates.loaded) },
          { title: 'Docs attached', render: (_: unknown, r) => (
            <Space>
              <Tag>{r.shipment.docs.length} docs</Tag>
              {r.shipment.docs.length === 0 && <Tag color="orange">None</Tag>}
            </Space>
          )},
          { title: 'Open discrepancies', render: (_: unknown, r) => {
            const open = r.shipment.discrepancies.filter(d => d.status === DiscrepancyStatus.Open);
            return open.length > 0
              ? <Space wrap>{open.slice(0, 2).map(d => <Tag key={d.id} color={d.severity === DiscrepancySeverity.Fail ? 'error' : 'warning'}>{d.code}</Tag>)}{open.length > 2 && <Tag>+{open.length - 2}</Tag>}</Space>
              : <Typography.Text type="secondary">—</Typography.Text>;
          }},
          { title: 'Action', render: (_: unknown, r) => (
            <Link to={`/scm/orders/${r.shipment.orderId}/verification/${r.shipment.id}`}>
              Open →
            </Link>
          )},
        ]}
      />
    </div>
  );
};

export default VerificationQueuePage;
