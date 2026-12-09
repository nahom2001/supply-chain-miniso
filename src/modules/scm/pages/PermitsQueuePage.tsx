import React, { useEffect, useState } from 'react';
import {Button,  Alert, Skeleton, Table, Tag, Space } from 'antd';
import { SafetyCertificateOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { listPermitsQueue } from '../services';
import type { ImportOrder } from '../domain/types';
import { useScmDb } from '../hooks/useScmDb';
import StatusTag from '../components/StatusTag';
import MoneyText from '../components/MoneyText';
import { formatDate } from '../utils/dates';
import { proformaTotalUSD, daysBetween } from '../domain/derived';
import { OrderStage, PaymentTerm } from '../domain/enums';
import PageHeader from '../components/PageHeader';

const PermitsQueuePage: React.FC = () => {
  const [orders, setOrders] = useState<ImportOrder[] | null>(null);
  const db = useScmDb();

  const refresh = () => void listPermitsQueue().then(setOrders);
  useEffect(refresh, [db]);

  if (!orders) return <Skeleton active />;

  const expiring30 = orders.filter((o) => {
    const p = o.permitId ? db.bankPermits[o.permitId] : undefined;
    return p?.validUntil && daysBetween(db.demoToday, p.validUntil) <= 30;
  });

  // LC follow-up overdue
  const overdueFollowups = orders.filter((o) => {
    const lc = o.lcId ? db.lettersOfCredit[o.lcId] : undefined;
    return lc?.followUpLog.some((e) => !e.checked && daysBetween(db.demoToday, e.dueDate) < 0);
  });

  return (
    <div>
      <PageHeader
        icon={<SafetyCertificateOutlined />}
        title="Permits & LC Queue"
        stats={[
          { label: 'In workflow', value: orders.length },
          { label: 'Permits expiring ≤30d', value: expiring30.length },
          { label: 'Overdue follow-ups', value: overdueFollowups.length },
        ]}
      />

      {overdueFollowups.length > 0 && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }}
          message={`${overdueFollowups.length} order(s) have overdue 15-day LC/CAD validity follow-ups.`} />
      )}

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table
        rowKey="id"
        dataSource={orders}
        size="small"
        scroll={{ x: 1100 }}
        pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Order', dataIndex: 'reference', render: (v: string, r) => <Link to={`/scm/orders/${r.id}#permit`}>{v}</Link> },
          { title: 'Stage', dataIndex: 'stage', render: (s: string) => <StatusTag status={s} /> },
          { title: 'Term', dataIndex: 'paymentTerm', render: (t: string) => <Tag>{t}</Tag> },
          { title: 'Supplier', render: (_: unknown, r) => db.suppliers[r.supplierId]?.name ?? '—' },
          { title: 'Bank', render: (_: unknown, r) => db.banks[r.bankId]?.name ?? '—' },
          { title: 'Total (USD)', render: (_: unknown, r) => <MoneyText value={proformaTotalUSD(r)} /> },
          {
            title: 'Permit No.', render: (_: unknown, r) => {
              const p = r.permitId ? db.bankPermits[r.permitId] : undefined;
              return p?.permitNo ? <Tag color="green">{p.permitNo}</Tag> : <Tag color="orange">Pending / requested</Tag>;
            },
          },
          {
            title: 'Permit valid until', render: (_: unknown, r) => {
              const p = r.permitId ? db.bankPermits[r.permitId] : undefined;
              if (!p?.validUntil) return '—';
              const left = daysBetween(db.demoToday, p.validUntil);
              return <span style={{ color: left <= 30 ? '#faad14' : undefined }}>{formatDate(p.validUntil)} ({left}d)</span>;
            },
          },
          {
            title: 'LC stage', render: (_: unknown, r) => {
              if (r.paymentTerm !== PaymentTerm.LC) return '—';
              const lc = r.lcId ? db.lettersOfCredit[r.lcId] : undefined;
              if (!lc) return <Tag>Not started</Tag>;
              const overdue = lc.followUpLog.some((e) => !e.checked && daysBetween(db.demoToday, e.dueDate) < 0);
              return (
                <Space size={4}>
                  <StatusTag status={r.stage} />
                  {overdue && <Tag color="error">Follow-up overdue</Tag>}
                  {lc.originalReceiptConfirmed && <Tag color="green">Original received</Tag>}
                </Space>
              );
            },
          },
          {
            title: 'Follow-up due', render: (_: unknown, r) => {
              const lc = r.lcId ? db.lettersOfCredit[r.lcId] : undefined;
              const next = lc?.followUpLog.find((e) => !e.checked);
              if (!next) return '—';
              const left = daysBetween(db.demoToday, next.dueDate);
              return <span style={{ color: left < 0 ? '#cf1322' : left <= 3 ? '#faad14' : undefined }}>{formatDate(next.dueDate)} ({left < 0 ? `${Math.abs(left)}d overdue` : `${left}d`})</span>;
            },
          },
          {
            title: 'Sent to supplier/beneficiary', render: (_: unknown, r) => {
              if (r.paymentTerm === PaymentTerm.CAD) {
                const p = r.permitId ? db.bankPermits[r.permitId] : undefined;
                return p?.sentToSupplier ? <Tag color="green">{formatDate(p.sentToSupplier.date)}</Tag> : (r.stage === OrderStage.PermitApproved ? <Tag color="orange">Not sent</Tag> : '—');
              }
              if (r.paymentTerm === PaymentTerm.LC) {
                const lc = r.lcId ? db.lettersOfCredit[r.lcId] : undefined;
                return lc?.sentToBeneficiaryDate ? <Tag color="green">{formatDate(lc.sentToBeneficiaryDate)}</Tag> : '—';
              }
              return '—';
            },
          },
        ]}
      />
    </div>
  );
};

export default PermitsQueuePage;
