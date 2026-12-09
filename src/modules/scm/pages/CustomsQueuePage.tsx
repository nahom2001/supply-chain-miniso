import React from 'react';
import {Button,  Alert, Table, Tag } from 'antd';
import { SafetyOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import StatusTag from '../components/StatusTag';
import { formatDate } from '../utils/dates';
import { money } from '../utils/format';
import { daysBetween } from '../domain/derived';
import { Role, ShipmentStatus } from '../domain/enums';
import { canAct } from '../domain/permissions';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

const CUSTOMS_STATUSES = [
  ShipmentStatus.HandedToTransitor, ShipmentStatus.TaxQuoted,
  ShipmentStatus.TaxPaid, ShipmentStatus.InCustoms,
  ShipmentStatus.AwaitingRemovalInstruction, ShipmentStatus.RemovalScheduled,
  ShipmentStatus.DeliveredToWarehouse,
];

const CustomsQueuePage: React.FC = () => {
  const db = useScmDb();
  const { role } = useRole();
  const today = db.demoToday;

  const rows = Object.values(db.shipments)
    .filter(s => CUSTOMS_STATUSES.includes(s.status))
    .map(s => {
      const order = db.orders[s.orderId];
      const customs = order?.customsId ? db.customs[order.customsId] : undefined;
      const taxPending = customs?.tax?.quoteAmountETB && !customs.tax.cpoRef;
      const removalReady = s.status === ShipmentStatus.AwaitingRemovalInstruction;
      return { key: s.id, shipment: s, order, customs, taxPending, removalReady };
    });

  const taxPendingCount = rows.filter(r => r.taxPending).length;
  const removalCount = rows.filter(r => r.removalReady).length;
  const deliveredCount = rows.filter(r => r.shipment.status === ShipmentStatus.DeliveredToWarehouse).length;

  return (
    <div>
      <PageHeader
        icon={<SafetyOutlined />}
        title="Customs & Clearance Queue"
        stats={[
          { label: 'In workflow', value: rows.length },
          { label: 'Tax CPOs to prepare', value: taxPendingCount },
          { label: 'Delivered', value: deliveredCount },
        ]}
      />

      {taxPendingCount > 0 && canAct('PREPARE_CPO', role) && (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message={`${taxPendingCount} tax CPO(s) need to be prepared by Finance.`} />
      )}
      {removalCount > 0 && role === Role.ImportManager && (
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message={`${removalCount} shipment(s) await your removal date and warehouse decision.`} />
      )}

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table size="small" rowKey="key" dataSource={rows} scroll={{ x: 1100 }} pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Shipment', render: (_: unknown, r) => <Link to={`/scm/orders/${r.shipment.orderId}`}>{r.shipment.invoiceNo}</Link> },
          { title: 'Order', render: (_: unknown, r) => r.order ? <Link to={`/scm/orders/${r.order.id}`}>{r.order.reference}</Link> : '—' },
          { title: 'Status', render: (_: unknown, r) => <StatusTag status={r.shipment.status} /> },
          { title: 'Transitor', render: (_: unknown, r) => r.customs?.transitorId ? db.transitors[r.customs.transitorId]?.name ?? '—' : '—' },
          { title: 'Tax quote (ETB)', render: (_: unknown, r) => r.customs?.tax?.quoteAmountETB ? money(r.customs.tax.quoteAmountETB, 'ETB') : '—' },
          { title: 'Tax CPO', render: (_: unknown, r) => r.customs?.tax?.cpoRef ? <Tag color="green">{r.customs.tax.cpoRef}</Tag> : (r.customs?.tax?.quoteAmountETB ? <Tag color="orange">Needs CPO</Tag> : '—') },
          { title: 'Removal date', render: (_: unknown, r) => {
            const d = r.customs?.removal?.date;
            if (!d) return '—';
            const left = daysBetween(today, d);
            return <span style={{ color: left < 0 ? C.error : left <= 2 ? C.warn : undefined }}>{formatDate(d)}</span>;
          }},
          { title: 'Warehouse', render: (_: unknown, r) => r.customs?.removal?.warehouseId ? db.warehouses[r.customs.removal.warehouseId]?.name ?? '—' : '—' },
          { title: 'Daily updates', render: (_: unknown, r) => r.customs?.dailyUpdates.length ?? 0 },
          { title: 'Delivery note', render: (_: unknown, r) => r.customs?.deliveryNote ? <Tag color="green">Signed {formatDate(r.customs.deliveryNote.date)}</Tag> : '—' },
        ]}
      />
    </div>
  );
};

export default CustomsQueuePage;
