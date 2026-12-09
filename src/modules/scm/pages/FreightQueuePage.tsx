import React from 'react';
import {Button,  Table, Tag } from 'antd';
import { BankOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useScmDb } from '../hooks/useScmDb';
import StatusTag from '../components/StatusTag';
import MoneyText from '../components/MoneyText';
import { money } from '../utils/format';
import { shipmentValueUSD, depositETB } from '../domain/derived';
import { ShipmentStatus } from '../domain/enums';
import PageHeader from '../components/PageHeader';

const FREIGHT_STATUSES = [
  ShipmentStatus.Settled,
  ShipmentStatus.FreightInvoiceRequested,
  ShipmentStatus.FreightSettled,
  ShipmentStatus.ContainerDepositPaid,
  ShipmentStatus.ReleasedByEsl,
];

const FreightQueuePage: React.FC = () => {
  const db = useScmDb();

  const rows = Object.values(db.shipments)
    .filter(s => FREIGHT_STATUSES.includes(s.status))
    .map(s => {
      const order = db.orders[s.orderId];
      const customs = order?.customsId ? db.customs[order.customsId] : undefined;
      const deposit = depositETB(s.containers);
      return { key: s.id, shipment: s, order, customs, deposit };
    });

  const pendingDeposit = rows.filter(r => !r.customs?.deposit?.cpoRef).length;
  const awaitingRelease = rows.filter(r => !r.customs?.release?.stampedAgreement).length;

  return (
    <div>
      <PageHeader
        icon={<BankOutlined />}
        title="Freight & Deposits Queue"
        stats={[
          { label: 'In workflow', value: rows.length },
          { label: 'Deposit CPO pending', value: pendingDeposit },
          { label: 'Awaiting ESL release', value: awaitingRelease },
        ]}
      />

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table size="small" rowKey="key" dataSource={rows} scroll={{ x: 1000 }} pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Shipment', render: (_: unknown, r) => <Link to={`/scm/orders/${r.shipment.orderId}`}>{r.shipment.invoiceNo}</Link> },
          { title: 'Order', render: (_: unknown, r) => r.order ? <Link to={`/scm/orders/${r.order.id}`}>{r.order.reference}</Link> : '—' },
          { title: 'Status', render: (_: unknown, r) => <StatusTag status={r.shipment.status} /> },
          { title: 'Value (USD)', render: (_: unknown, r) => <MoneyText value={shipmentValueUSD(r.shipment)} /> },
          { title: 'Containers', render: (_: unknown, r) => r.shipment.containers.length },
          { title: 'Deposit (ETB)', render: (_: unknown, r) => r.deposit > 0 ? money(r.deposit, 'ETB') : '—' },
          { title: 'Freight invoice', render: (_: unknown, r) => r.customs?.freight?.invoiceRef ? <Tag color="green">{r.customs.freight.invoiceRef}</Tag> : <Tag>Pending</Tag> },
          { title: 'Settlement advice', render: (_: unknown, r) => r.customs?.freight?.settlementAdviceRef ? <Tag color="green">Yes</Tag> : <Tag>Pending</Tag> },
          { title: 'CPO ref', render: (_: unknown, r) => r.customs?.deposit?.cpoRef ?? <Tag color="orange">Not prepared</Tag> },
          { title: 'ESL release', render: (_: unknown, r) => r.customs?.release?.stampedAgreement ? <Tag color="green">Complete</Tag> : <Tag>Pending</Tag> },
        ]}
      />
    </div>
  );
};

export default FreightQueuePage;
