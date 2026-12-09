import React from 'react';
import {Button,  Alert, Table, Tag, Typography } from 'antd';
import { FileDoneOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useScmDb } from '../hooks/useScmDb';
import StatusTag from '../components/StatusTag';
import MoneyText from '../components/MoneyText';
import { formatDate } from '../utils/dates';
import { money } from '../utils/format';
import { unshippedBalanceUSD, proformaTotalUSD } from '../domain/derived';
import { OrderStage, ShipmentStatus } from '../domain/enums';

import PageHeader from '../components/PageHeader';

const CloseOutQueuePage: React.FC = () => {
  const db = useScmDb();

  const rows = Object.values(db.orders)
    .filter(o => {
      if (o.stage === OrderStage.Closed || o.stage === OrderStage.Cancelled) return false;
      return o.shipmentIds.some(sid => {
        const s = db.shipments[sid];
        return s && [
          ShipmentStatus.DeliveredToWarehouse, ShipmentStatus.FinanceCloseOut,
          ShipmentStatus.DepositRefundPending, ShipmentStatus.Closed,
        ].includes(s.status);
      });
    })
    .map(o => {
      const co = o.closeOutId ? db.closeOuts[o.closeOutId] : undefined;
      const unshipped = unshippedBalanceUSD(db, o);
      const fxCancelled = db.fxAllocations[o.fxAllocationId ?? '']?.cancellation?.requested ?? false;
      const readyToClose = co?.financeSignOff && co.nbRegistration && co.eslInterchange?.printout?.received &&
        o.shipmentIds.every(sid => db.shipments[sid]?.status === ShipmentStatus.Closed) &&
        (unshipped < 0.01 || fxCancelled);
      return { key: o.id, order: o, co, unshipped, readyToClose };
    });

  const pendingSignoff = rows.filter(r => !r.co?.financeSignOff).length;
  const readyToClose = rows.filter(r => r.readyToClose).length;

  return (
    <div>
      <PageHeader
        icon={<FileDoneOutlined />}
        title="Close-out Queue"
        stats={[
          { label: 'In close-out', value: rows.length },
          { label: 'Finance sign-off pending', value: pendingSignoff },
          { label: 'Ready to close', value: readyToClose },
        ]}
      />

      {readyToClose > 0 && (
        <Alert type="success" showIcon style={{ marginBottom: 12 }}
          message={`${readyToClose} order(s) meet all close-out conditions. Finance can close them.`} />
      )}

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table size="small" rowKey="key" dataSource={rows} scroll={{ x: 1100 }} pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Order', render: (_: unknown, r) => <Link to={`/scm/orders/${r.order.id}`}>{r.order.reference}</Link> },
          { title: 'Stage', render: (_: unknown, r) => <StatusTag status={r.order.stage} /> },
          { title: 'Term', render: (_: unknown, r) => <Tag>{r.order.paymentTerm}</Tag> },
          { title: 'Total (USD)', render: (_: unknown, r) => <MoneyText value={proformaTotalUSD(r.order)} /> },
          { title: 'Unshipped balance', render: (_: unknown, r) => r.unshipped > 0.01 ? <Typography.Text type="warning">{money(r.unshipped)}</Typography.Text> : <Tag color="green">None</Tag> },
          { title: 'Finance sign-off', render: (_: unknown, r) => r.co?.financeSignOff ? <Tag color="green">{formatDate(r.co.financeSignOff.date)}</Tag> : <Tag color="orange">Pending</Tag> },
          { title: 'NB registration', render: (_: unknown, r) => r.co?.nbRegistration ? <Tag color="green">Done</Tag> : <Tag>Pending</Tag> },
          { title: 'ESL interchange', render: (_: unknown, r) => r.co?.eslInterchange?.sentDate ? <Tag color="blue">Sent</Tag> : <Tag>Pending</Tag> },
          { title: 'ESL printout', render: (_: unknown, r) => r.co?.eslInterchange?.printout?.received ? <Tag color="green">Received</Tag> : <Tag>Pending</Tag> },
          { title: 'Refund (ETB)', render: (_: unknown, r) => r.co?.eslInterchange?.printout?.refundETB ? money(r.co.eslInterchange.printout.refundETB, 'ETB') : '—' },
          { title: 'Ready', render: (_: unknown, r) => r.readyToClose ? <Tag color="success">Ready to close</Tag> : <Tag>Pending</Tag> },
        ]}
      />
    </div>
  );
};

export default CloseOutQueuePage;
