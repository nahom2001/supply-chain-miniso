import React, { useEffect, useState } from 'react';
import {Button,  Skeleton, Table, Tag } from 'antd';
import { FileProtectOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { listInsuranceQueue } from '../services';
import type { ImportOrder } from '../domain/types';
import { useScmDb } from '../hooks/useScmDb';
import StatusTag from '../components/StatusTag';
import MoneyText from '../components/MoneyText';
import { formatDate } from '../utils/dates';
import { proformaTotalUSD } from '../domain/derived';
import PageHeader from '../components/PageHeader';

const InsuranceQueuePage: React.FC = () => {
  const [orders, setOrders] = useState<ImportOrder[] | null>(null);
  const db = useScmDb();

  const refresh = () => void listInsuranceQueue().then(setOrders);
  useEffect(refresh, [db]);

  if (!orders) return <Skeleton active />;

  const approved = orders.filter((o) => !!db.insurancePolicies[o.insurancePolicyId ?? '']?.policyNo);
  const pending = orders.filter((o) => !db.insurancePolicies[o.insurancePolicyId ?? '']?.policyNo);

  return (
    <div>
      <PageHeader
        icon={<FileProtectOutlined />}
        title="Insurance Queue"
        stats={[
          { label: 'In progress', value: orders.length },
          { label: 'Awaiting approval', value: pending.length },
          { label: 'Approved', value: approved.length },
        ]}
      />

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table
        rowKey="id"
        dataSource={orders}
        size="small"
        scroll={{ x: 1000 }}
        pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Order', dataIndex: 'reference', render: (v: string, r) => <Link to={`/scm/orders/${r.id}#insurance`}>{v}</Link> },
          { title: 'Stage', dataIndex: 'stage', render: (s: string) => <StatusTag status={s} /> },
          { title: 'Term', dataIndex: 'paymentTerm', render: (t: string) => <Tag>{t}</Tag> },
          { title: 'Supplier', render: (_: unknown, r) => db.suppliers[r.supplierId]?.name ?? '—' },
          { title: 'Total (USD)', render: (_: unknown, r) => <MoneyText value={proformaTotalUSD(r)} /> },
          {
            title: 'Policy No.', render: (_: unknown, r) => {
              const ins = r.insurancePolicyId ? db.insurancePolicies[r.insurancePolicyId] : undefined;
              return ins?.policyNo ? <Tag color="green">{ins.policyNo}</Tag> : <Tag color="orange">Pending</Tag>;
            },
          },
          {
            title: 'Policy date', render: (_: unknown, r) => {
              const ins = r.insurancePolicyId ? db.insurancePolicies[r.insurancePolicyId] : undefined;
              return ins?.policyDate ? formatDate(ins.policyDate) : '—';
            },
          },
          {
            title: 'Partial letters', render: (_: unknown, r) => {
              const ins = r.insurancePolicyId ? db.insurancePolicies[r.insurancePolicyId] : undefined;
              const count = ins?.partialShipmentLetters.length ?? 0;
              return count > 0 ? <Tag color="blue">{count}</Tag> : '—';
            },
          },
          {
            title: 'Attached to permit?', render: (_: unknown, r) => {
              const hasPermit = !!r.permitId;
              const hasIns = !!db.insurancePolicies[r.insurancePolicyId ?? '']?.policyNo;
              return hasIns && hasPermit ? <Tag color="green">Yes</Tag> : hasIns ? <Tag color="orange">Permit pending</Tag> : <Tag>No</Tag>;
            },
          },
        ]}
      />
    </div>
  );
};

export default InsuranceQueuePage;
