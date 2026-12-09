import React, { useEffect, useState } from 'react';
import { Alert, App as AntApp, Button, Skeleton, Table, Tag, Tooltip, Typography } from 'antd';
import { BankOutlined, EditOutlined , ReloadOutlined} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { listFxQueue, recordFxApproval, registerEsw } from '../services';
import type { ImportOrder } from '../domain/types';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import StatusTag from '../components/StatusTag';
import FxCountdownTag from '../components/FxCountdownTag';
import MoneyText from '../components/MoneyText';
import { fxAllocationState, proformaTotalUSD } from '../domain/derived';
import { FxAllocationState, Role } from '../domain/enums';
import PageHeader from '../components/PageHeader';

const FxQueuePage: React.FC = () => {
  const [orders, setOrders] = useState<ImportOrder[] | null>(null);
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();

  const refresh = () => void listFxQueue().then(setOrders);
  useEffect(refresh, [db]);

  if (!orders) return <Skeleton active />;

  const expiring = orders.filter((o) => {
    const fx = o.fxAllocationId ? db.fxAllocations[o.fxAllocationId] : undefined;
    const s = fxAllocationState(fx, db.demoToday);
    return s === FxAllocationState.ExpiringSoon || s === FxAllocationState.Expired;
  });

  const isOps = role === Role.OperationsManager;

  return (
    <div>
      <PageHeader
        icon={<BankOutlined />}
        title="Bank & FX Queue"
        description="FX requests, approvals and ESW registrations"
        stats={[
          { label: 'In workflow', value: orders.length },
          { label: 'Expiring/expired', value: expiring.length },
        ]}
      />

      {expiring.length > 0 && <Alert type="error" showIcon style={{ marginBottom: 12 }} message={`${expiring.length} FX allocation(s) need urgent attention.`} />}

      <div style={{textAlign:"right",marginBottom:8}}><Button size="small" icon={<ReloadOutlined />} onClick={() => window.location.reload()} /></div>
      <Table
        rowKey="id"
        dataSource={orders}
        size="small"
        scroll={{ x: 1000 }}
        pagination={{ pageSize: 15 }}
        columns={[
          {
            title: 'Order', dataIndex: 'reference',
            render: (v: string, r) => <Link to={`/scm/orders/${r.id}#fxbank`}>{v}</Link>,
          },
          { title: 'Stage', dataIndex: 'stage', render: (s: string) => <StatusTag status={s} /> },
          { title: 'Term', dataIndex: 'paymentTerm', render: (t: string) => <Tag>{t}</Tag> },
          { title: 'Supplier', render: (_: unknown, r) => db.suppliers[r.supplierId]?.name ?? '—' },
          { title: 'Bank', render: (_: unknown, r) => db.banks[r.bankId]?.name ?? '—' },
          { title: 'Total (USD)', render: (_: unknown, r) => <MoneyText value={proformaTotalUSD(r)} /> },
          {
            title: 'FX ref', render: (_: unknown, r) => {
              const fx = r.fxAllocationId ? db.fxAllocations[r.fxAllocationId] : undefined;
              return fx?.approval?.ref ?? (fx ? <Tag color="orange">Awaiting approval</Tag> : <Tag>No request</Tag>);
            },
          },
          {
            title: 'FX window', render: (_: unknown, r) => {
              const fx = r.fxAllocationId ? db.fxAllocations[r.fxAllocationId] : undefined;
              return <FxCountdownTag approvalDate={fx?.approval?.date} />;
            },
          },
          {
            title: 'ESW reg.', render: (_: unknown, r) => {
              const fx = r.fxAllocationId ? db.fxAllocations[r.fxAllocationId] : undefined;
              return fx?.eswRegistration ? <Tag color="green">{fx.eswRegistration.ref}</Tag> : <Tag>Pending</Tag>;
            },
          },
          {
            title: 'Actions', render: (_: unknown, r) => {
              const fx = r.fxAllocationId ? db.fxAllocations[r.fxAllocationId] : undefined;
              if (!isOps) return <Tag>No action</Tag>;
              if (!fx) return null;
              if (!fx.approval) return (
                <Tooltip title="Record the bank's FX approval reference and date">
                  <Button size="small" icon={<EditOutlined />}
                    onClick={() => { void recordFxApproval(r.id, 'REF-' + r.id, new Date().toISOString().slice(0, 10), roleLabel).then((res) => { if (res.ok) { message.success(res.message); refresh(); } else message.error(res.message); }); }}>
                    Record approval
                  </Button>
                </Tooltip>
              );
              if (!fx.eswRegistration) return (
                <Tooltip title="Register the FX approval on ESW (must be inside the 15-day window)">
                  <Button size="small" icon={<EditOutlined />}
                    onClick={() => { void registerEsw(r.id, 'ESW-' + r.id, roleLabel).then((res) => { if (res.ok) { message.success(res.message); refresh(); } else message.error(res.message); }); }}>
                    Register on ESW
                  </Button>
                </Tooltip>
              );
              return <Tag color="green">Complete</Tag>;
            },
          },
        ]}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: 8, fontSize: 12 }}>
        Quick actions here update the record. Open the Import File for full detail and form-based entry.
      </Typography.Paragraph>
    </div>
  );
};

export default FxQueuePage;
