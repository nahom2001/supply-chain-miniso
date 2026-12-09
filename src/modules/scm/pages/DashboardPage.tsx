import React, { useEffect, useState } from 'react';
import { Alert, Badge, Card, Col, Progress, Row, Skeleton, Statistic, Table, Typography } from 'antd';
import {
  WarningOutlined,
  FileSyncOutlined,
  DollarOutlined,
  StockOutlined,
  CloudSyncOutlined,
  DashboardOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { getDashboardKpis, type DashboardKpis } from '../services';
import { computeInventoryKpis, type InventoryKpis } from '../services/inventory';
import { useRole } from '../hooks/useRole';
import { useScmDb } from '../hooks/useScmDb';
import { money } from '../utils/format';
import StatusTag from '../components/StatusTag';
import { Role } from '../domain/enums';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';
import EmptyState from '../components/EmptyState';

const DashboardPage: React.FC = () => {
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const { role, roleLabel } = useRole();
  const db = useScmDb(); // subscribe to store changes so dashboard updates live

  // Inventory KPIs are synchronous (derived from the store)
  const invKpis: InventoryKpis = computeInventoryKpis();

  useEffect(() => {
    void getDashboardKpis().then(setKpis);
  }, [db]); // re-run when store changes

  if (!kpis) return <Skeleton active paragraph={{ rows: 8 }} />;

  const myActions = myPendingActions(role, kpis);

  const totalFiles = kpis.filesByStage.reduce((s, f) => s + f.count, 0);

  return (
    <div>
      <PageHeader
        icon={<DashboardOutlined />}
        title="Supply Chain Overview"
        description="Import pipeline, stock, and sync health at a glance"
        stats={[
          { label: 'Open files', value: totalFiles },
          { label: 'Open discrepancies', value: kpis.openDiscrepancies },
          { label: 'Available to sell', value: `${invKpis.available} units` },
        ]}
      />
      <Row gutter={[16, 16]}>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Open import files" value={kpis.filesByStage.reduce((s, f) => s + f.count, 0)} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title="FX allocations expiring soon"
              value={kpis.fxExpiringSoon}
              prefix={<WarningOutlined style={{ color: C.warn }} />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="FX allocations expired" value={kpis.fxExpired} valueStyle={{ color: C.error }} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Permits / LCs nearing expiry (30d)" value={kpis.permitsNearExpiry} />
          </Card>
        </Col>

        <Col span={6}>
          <Card size="small">
            <Statistic
              title="Pending management approvals"
              value={kpis.pendingMgmtApprovals}
              prefix={<FileSyncOutlined style={{ color: C.warn }} />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Shipments in transit" value={kpis.shipmentsInTransit} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Document sets awaiting verification" value={kpis.docSetsAwaitingVerification} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Open discrepancies" value={kpis.openDiscrepancies} valueStyle={{ color: C.error }} />
          </Card>
        </Col>

        <Col span={6}>
          <Card size="small">
            <Statistic
              title="Container deposits outstanding"
              value={kpis.containerDepositsOutstanding}
              prefix={<DollarOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Tax CPOs pending" value={kpis.taxCposPending} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Expected deliveries" value={kpis.expectedDeliveries} />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic title="Deposit refunds pending" value={kpis.depositRefundsPending} />
          </Card>
        </Col>

        <Col span={8}>
          <Card size="small">
            <Statistic
              title="Incoming (in transit, unsellable)"
              value={invKpis.inTransit}
              prefix={<StockOutlined />}
              suffix="units"
            />
          </Card>
        </Col>
        <Col span={8}>
          <Card size="small">
            <Statistic
              title="Available to sell (on hand − reserved − held)"
              value={invKpis.available}
              suffix="units"
              valueStyle={{ color: invKpis.available > 0 ? C.success : C.muted }}
            />
            <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
              On hand: {invKpis.onHand} · Reserved: {invKpis.reserved} · Held: {invKpis.held}
            </div>
          </Card>
        </Col>
        <Col span={8}>
          <Card size="small" title={<><CloudSyncOutlined /> E-commerce sync health</>}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <Typography.Text>Synced</Typography.Text>
              <Badge status="success" text={String(invKpis.syncHealth.synced)} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <Typography.Text>Failing</Typography.Text>
              <Badge status="error" text={String(invKpis.syncHealth.failing)} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography.Text>Pending</Typography.Text>
              <Badge status="default" text={String(invKpis.syncHealth.pending)} />
            </div>
            {invKpis.syncHealth.total > 0 && (
              <Progress
                percent={Math.round((invKpis.syncHealth.synced / invKpis.syncHealth.total) * 100)}
                size="small"
                status={invKpis.syncHealth.failing > 0 ? 'exception' : 'normal'}
                style={{ marginTop: 8 }}
              />
            )}
            <Link to="/scm/stock/availability" style={{ fontSize: 11 }}>Manage →</Link>
            {invKpis.syncHealth.failing > 0 && (
              <div style={{ fontSize: 11, color: C.error, marginTop: 4 }}>
                {invKpis.syncHealth.failing} SKU(s) failing — <Link to="/scm/stock/availability">retry</Link>
              </div>
            )}
          </Card>
        </Col>
        <Col span={8}>
          <Card size="small" title="Import files by stage">
            {kpis.filesByStage.map((f) => (
              <div key={f.stage} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                <StatusTag status={f.stage} />
                <Typography.Text>{f.count}</Typography.Text>
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={12}>
          <Card size="small" title={`My pending actions — ${roleLabel}`}>
            {myActions.length === 0 ? (
              <EmptyState description="Nothing pending for this role." />
            ) : (
              <ul style={{ paddingLeft: 20 }}>
                {myActions.map((a, i) => (
                  <li key={i}>
                    <Link to={a.to}>{a.label}</Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Col>
        <Col span={12}>
          <Card size="small" title="Unshipped balances awaiting a cancellation decision">
            {kpis.unshippedBalanceAwaitingDecision.length === 0 ? (
              <EmptyState description="None." />
            ) : (
              <Table
                size="small"
                pagination={false}
                dataSource={kpis.unshippedBalanceAwaitingDecision}
                rowKey="orderId"
                columns={[
                  { title: 'Order', dataIndex: 'reference', render: (v: string, r) => <Link to={`/scm/orders/${r.orderId}`}>{v}</Link> },
                  { title: 'Unshipped balance', dataIndex: 'balanceUSD', render: (v: number) => money(v), align: 'right' as const },
                ]}
              />
            )}
          </Card>
        </Col>
      </Row>

      {kpis.uncoveredLinesByOrder.length > 0 && (
        <Alert
          style={{ marginTop: 16 }}
          type="info"
          showIcon
          message="Proforma lines not yet covered by any permit"
          description={
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              {kpis.uncoveredLinesByOrder.map((r) => (
                <li key={r.orderId}>
                  <Link to={`/scm/orders/${r.orderId}`}>{r.reference}</Link>: {r.uncovered} line(s) uncovered (permit
                  coverage is line-scoped).
                </li>
              ))}
            </ul>
          }
        />
      )}
    </div>
  );
};

interface MyAction {
  label: string;
  to: string;
}

function myPendingActions(role: Role, kpis: DashboardKpis): MyAction[] {
  const actions: MyAction[] = [];
  if (kpis.pendingMgmtApprovals > 0 && role === Role.HigherManagement)
    actions.push({ label: `${kpis.pendingMgmtApprovals} proforma(s) awaiting your approval`, to: '/scm/orders' });
  if (kpis.docSetsAwaitingVerification > 0 && (role === Role.OperationsManager || role === Role.HigherManagement))
    actions.push({ label: `${kpis.docSetsAwaitingVerification} document set(s) awaiting verification`, to: '/scm/queues/verification' });
  if (kpis.openDiscrepancies > 0 && role === Role.OperationsManager)
    actions.push({ label: `${kpis.openDiscrepancies} open discrepancy(ies) to triage`, to: '/scm/queues/verification' });
  if (kpis.fxExpiringSoon > 0 && role === Role.OperationsManager)
    actions.push({ label: `${kpis.fxExpiringSoon} FX allocation(s) expiring soon — register on ESW`, to: '/scm/queues/fx' });
  if (kpis.unshippedBalanceAwaitingDecision.length > 0 && role === Role.ImportManager)
    actions.push({ label: 'Unshipped balance(s) awaiting your cancellation decision', to: '/scm/orders' });
  if (kpis.taxCposPending > 0 && role === Role.Finance)
    actions.push({ label: 'Tax CPO(s) to prepare', to: '/scm/queues/customs' });
  return actions;
}

export default DashboardPage;
