import React from 'react';
import {Button,  Alert, Badge, Table, Tag, Typography } from 'antd';
import { TruckOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useScmDb } from '../hooks/useScmDb';
import StatusTag from '../components/StatusTag';
import MoneyText from '../components/MoneyText';
import { formatDate } from '../utils/dates';
import { daysBetween, shipmentValueUSD } from '../domain/derived';
import { DiscrepancyStatus, ShipmentStatus } from '../domain/enums';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

const ACTIVE_STATUSES: ShipmentStatus[] = [
  ShipmentStatus.AwaitingDraftDocs,
  ShipmentStatus.DraftDocsUnderReview,
  ShipmentStatus.AmendmentRequested,
  ShipmentStatus.DocsFinalized,
  ShipmentStatus.OriginalsInTransit,
  ShipmentStatus.OriginalsAtBank,
  ShipmentStatus.VerificationPending,
  ShipmentStatus.RevisionRequested,
  ShipmentStatus.VerificationApproved,
  ShipmentStatus.SettlementDecisionPending,
];

const ShipmentsQueuePage: React.FC = () => {
  const db = useScmDb();
  const today = db.demoToday;

  const rows = Object.values(db.shipments)
    .filter(s => ACTIVE_STATUSES.includes(s.status))
    .map(s => {
      const order = db.orders[s.orderId];
      const openDisc = s.discrepancies.filter(d => d.status === DiscrepancyStatus.Open || d.status === DiscrepancyStatus.RevisionRequested).length;
      const eta = s.dates.etaPort;
      const daysToEta = eta ? daysBetween(today, eta) : null;
      return { key: s.id, shipment: s, order, openDisc, daysToEta, eta };
    });

  const needingVerification = rows.filter(r =>
    r.shipment.status === ShipmentStatus.VerificationPending || r.shipment.status === ShipmentStatus.RevisionRequested
  );
  const openDiscTotal = rows.reduce((s, r) => s + r.openDisc, 0);

  return (
    <div>
      <PageHeader
        icon={<TruckOutlined />}
        title="Shipments Queue"
        stats={[
          { label: 'Active', value: rows.length },
          { label: 'Awaiting verification', value: needingVerification.length },
          { label: 'Open discrepancies', value: openDiscTotal },
        ]}
      />

      {needingVerification.length > 0 && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message={`${needingVerification.length} shipment(s) are waiting for document verification or have revision requests pending.`} />
      )}

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table
        size="small"
        rowKey="key"
        dataSource={rows}
        scroll={{ x: 1100 }}
        pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Shipment', dataIndex: ['shipment', 'invoiceNo'],
            render: (v: string, r) => <Link to={`/scm/orders/${r.shipment.orderId}`}>{v}</Link> },
          { title: 'Order', render: (_: unknown, r) =>
            r.order ? <Link to={`/scm/orders/${r.order.id}`}>{r.order.reference}</Link> : '—' },
          { title: 'Status', render: (_: unknown, r) => <StatusTag status={r.shipment.status} /> },
          { title: 'Term', render: (_: unknown, r) => r.order ? <Tag>{r.order.paymentTerm}</Tag> : '—' },
          { title: 'Value (USD)', render: (_: unknown, r) => <MoneyText value={shipmentValueUSD(r.shipment)} /> },
          { title: 'Loaded', render: (_: unknown, r) => formatDate(r.shipment.dates.loaded) },
          { title: 'ETA port', render: (_: unknown, r) => {
            if (!r.eta) return '—';
            const color = r.daysToEta !== null && r.daysToEta < 0 ? C.error : r.daysToEta !== null && r.daysToEta <= 7 ? C.warn : undefined;
            return <span style={{ color }}>{formatDate(r.eta)}{r.daysToEta !== null ? ` (${r.daysToEta < 0 ? `${Math.abs(r.daysToEta)}d ago` : `${r.daysToEta}d`})` : ''}</span>;
          }},
          { title: 'DHL', render: (_: unknown, r) => r.shipment.dhlTrackingNo ?? <Tag color="orange">Not set</Tag> },
          { title: 'Discrepancies', render: (_: unknown, r) => r.openDisc > 0
            ? <Badge count={r.openDisc} style={{ backgroundColor: C.error }} />
            : <Typography.Text type="secondary">—</Typography.Text> },
          { title: 'Verification', render: (_: unknown, r) =>
            (r.shipment.status === ShipmentStatus.VerificationPending || r.shipment.status === ShipmentStatus.RevisionRequested ||
             r.shipment.status === ShipmentStatus.VerificationApproved) ? (
              <Link to={`/scm/orders/${r.shipment.orderId}/verification/${r.shipment.id}`}>
                Open →
              </Link>
            ) : '—' },
        ]}
      />
    </div>
  );
};

export default ShipmentsQueuePage;
