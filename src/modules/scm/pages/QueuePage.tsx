import React, { useMemo } from 'react';
import { Table, Typography } from 'antd';
import { Link, useParams } from 'react-router-dom';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import StatusTag from '../components/StatusTag';
import MoneyText from '../components/MoneyText';
import { OrderStage, ShipmentStatus } from '../domain/enums';
import { fxAllocationState, shipmentValueUSD, unshippedBalanceUSD } from '../domain/derived';
import { canAct } from '../domain/permissions';
import { Abbr } from '../components/AbbreviationTooltip';

interface QueuePageProps {
  titleByQueue: Record<string, string>;
}

const FX_STAGES = [OrderStage.FxRequested, OrderStage.MarginRequested, OrderStage.FxApproved];
const PERMIT_STAGES = [
  OrderStage.PermitRequested,
  OrderStage.PermitApproved,
  OrderStage.LcDraftWithBeneficiary,
  OrderStage.LcCorrections,
  OrderStage.FinalLcIssued,
  OrderStage.LcSent,
];
const CUSTOMS_SHIPMENT_STAGES = [
  ShipmentStatus.HandedToTransitor,
  ShipmentStatus.TaxQuoted,
  ShipmentStatus.TaxPaid,
  ShipmentStatus.InCustoms,
  ShipmentStatus.AwaitingRemovalInstruction,
  ShipmentStatus.RemovalScheduled,
  ShipmentStatus.DeliveredToWarehouse,
];

const QueuePage: React.FC<QueuePageProps> = ({ titleByQueue }) => {
  const { queueId } = useParams<{ queueId: string }>();
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const title = titleByQueue[queueId ?? ''] ?? 'Queue';

  const rows = useMemo(() => {
    const orders = Object.values(db.orders);
    switch (queueId) {
      case 'fx':
        return orders
          .filter((o) => FX_STAGES.includes(o.stage))
          .map((o) => ({
            key: o.id,
            order: o.reference,
            stage: o.stage,
            detail: o.fxAllocationId ? db.fxAllocations[o.fxAllocationId]?.requestRef ?? '—' : '—',
            fx: o.fxAllocationId ? fxAllocationState(db.fxAllocations[o.fxAllocationId], db.demoToday) : undefined,
            amount: o.fxAllocationId ? db.fxAllocations[o.fxAllocationId]?.margin?.invoiceValueUSD : undefined,
            link: `/scm/orders/${o.id}`,
          }));
      case 'insurance':
        return orders
          .filter((o) => o.stage === OrderStage.InsuranceRequested)
          .map((o) => ({
            key: o.id,
            order: o.reference,
            stage: o.stage,
            detail: o.insurancePolicyId ? db.insurancePolicies[o.insurancePolicyId]?.requestRef ?? '—' : '—',
            link: `/scm/orders/${o.id}`,
          }));
      case 'permits':
        return orders
          .filter((o) => PERMIT_STAGES.includes(o.stage))
          .map((o) => ({
            key: o.id,
            order: o.reference,
            stage: o.stage,
            detail: o.permitId ? db.bankPermits[o.permitId]?.permitNo ?? '—' : '—',
            link: `/scm/orders/${o.id}`,
          }));
      case 'shipments':
        return Object.values(db.shipments)
          .filter((s) => !['Closed', 'Received (GRN)'].includes(s.status))
          .map((s) => ({
            key: s.id,
            order: db.orders[s.orderId]?.reference ?? s.orderId,
            stage: s.status,
            detail: s.invoiceNo,
            value: shipmentValueUSD(s),
            link: `/scm/orders/${s.orderId}`,
          }));
      case 'verification':
        return Object.values(db.shipments)
          .filter((s) => s.status === ShipmentStatus.VerificationPending || s.status === ShipmentStatus.RevisionRequested)
          .map((s) => ({
            key: s.id,
            order: db.orders[s.orderId]?.reference ?? s.orderId,
            stage: s.status,
            detail: `${s.discrepancies.length} discrepancy(ies)`,
            value: shipmentValueUSD(s),
            link: `/scm/orders/${s.orderId}`,
          }));
      case 'customs':
        return Object.values(db.shipments)
          .filter((s) => CUSTOMS_SHIPMENT_STAGES.includes(s.status))
          .map((s) => ({
            key: s.id,
            order: db.orders[s.orderId]?.reference ?? s.orderId,
            stage: s.status,
            detail: s.invoiceNo,
            link: `/scm/orders/${s.orderId}`,
          }));
      case 'closeout':
        return orders
          .filter((o) => o.stage === OrderStage.FullyShipped || o.stage === OrderStage.PartiallyShipped)
          .map((o) => ({
            key: o.id,
            order: o.reference,
            stage: o.stage,
            detail: o.closeOutId ? 'close-out in progress' : 'not started',
            balance: unshippedBalanceUSD(db, o),
            link: `/scm/orders/${o.id}`,
          }));
      default:
        return [];
    }
  }, [db, queueId]);

  const roleNote =
    queueId === 'customs' && canAct('PREPARE_CPO', role) ? (
      <>
        Viewing as {roleLabel}: you can prepare the tax <Abbr k="CPO" />.
      </>
    ) : undefined;

  return (
    <div>
      <Typography.Title level={4}>{title}</Typography.Title>
      {roleNote && <Typography.Paragraph type="secondary">{roleNote}</Typography.Paragraph>}
      <Table
        size="small"
        dataSource={rows as Record<string, unknown>[]}
        columns={[
          {
            title: queueId === 'shipments' || queueId === 'verification' || queueId === 'customs' ? 'Shipment' : 'Order',
            dataIndex: 'order',
            render: (v: string, r: Record<string, unknown>) => <Link to={String(r.link)}>{v}</Link>,
          },
          { title: 'Stage / status', dataIndex: 'stage', render: (s: string) => <StatusTag status={s} /> },
          { title: 'Detail', dataIndex: 'detail' },
          {
            title: queueId === 'fx' ? 'FX window' : 'Value',
            dataIndex: queueId === 'fx' ? 'fx' : 'value',
            render: (v: unknown, r: Record<string, unknown>) =>
              queueId === 'fx'
                ? v
                  ? <StatusTag status={String(v)} />
                  : '—'
                : (r.value ?? r.balance) !== undefined
                  ? <MoneyText value={Number(r.value ?? r.balance)} />
                  : '—',
          },
        ]}
        pagination={{ pageSize: 10, showSizeChanger: false }}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: 8, fontSize: 12 }}>
        Queue pages list cross-order work; every row links back to the Import File. Full management — Phase 3.
      </Typography.Paragraph>
    </div>
  );
};

export default QueuePage;
