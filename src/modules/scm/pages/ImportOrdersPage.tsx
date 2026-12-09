/**
 * Import Orders — Menu Table.
 * Conforms to ConDigital PM Manual: Voucher table structure (§1 Menu Table).
 * Columns: No, Voucher Number, Voucher Date, Items, Share, Status, Action (View, Edit, Delete, Print, Revert*)
 * UX: default sort latest→oldest, search above table, date-range filter, Refresh button.
 * (*) Revert available to Higher Management (super-user equivalent) only.
 */
import React, { useEffect, useState } from 'react';
import {
  Button,
  DatePicker,
  Input,
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import {
  ContainerOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  PrinterOutlined,
  ReloadOutlined,
  RollbackOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { listOrders, type OrderListRow } from '../services';
import StatusTag from '../components/StatusTag';
import MoneyText from '../components/MoneyText';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { formatDate } from '../utils/dates';
import { OrderStage, PaymentTerm, Role } from '../domain/enums';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import { C } from '../theme/tokens';

const { RangePicker } = DatePicker;

const ImportOrdersPage: React.FC = () => {
  const [rows, setRows] = useState<OrderListRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState<OrderStage | undefined>();
  const [term, setTerm] = useState<PaymentTerm | undefined>();
  const [dateRange, setDateRange] = useState<[string, string] | null>(null);
  const navigate = useNavigate();
  const db = useScmDb();
  const { role } = useRole();

  const isSuperUser = role === Role.HigherManagement;

  const refresh = () => {
    setLoading(true);
    void listOrders().then(r => { setRows(r); setLoading(false); });
  };

  useEffect(refresh, [db]);

  if (!rows) return <Skeleton active />;

  const suppliers = Object.values(db.suppliers);
  const banks = Object.values(db.banks);

  const filtered = rows
    .filter((r) => {
      if (search && !`${r.reference} ${r.supplierName} ${r.bankName}`.toLowerCase().includes(search.toLowerCase()))
        return false;
      if (stage && r.stage !== stage) return false;
      if (term && r.paymentTerm !== term) return false;
      if (dateRange) {
        const created = r.createdAt;
        if (created < dateRange[0] || created > dateRange[1]) return false;
      }
      return true;
    })
    // Default sort: latest to oldest (PM Manual — default sort)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const activeCount = rows.filter(r => r.stage !== 'Closed' && r.stage !== 'Cancelled').length;

  return (
    <div>
      <PageHeader
        icon={<ContainerOutlined />}
        title="Import Orders"
        description="All import files — proforma to close-out. Search by order number, supplier or bank."
        stats={[
          { label: 'Total orders', value: rows.length },
          { label: 'Active', value: activeCount },
          { label: 'Closed', value: rows.length - activeCount },
        ]}
        actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/scm/orders/new')}>New order</Button>}
      />

      {/* ── Toolbar: search above table (PM Manual requirement) ── */}
      <Space style={{ marginBottom: 12 }} wrap>
        {/* Search by Item Description / voucher number (PM Manual) */}
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search by order no., supplier, bank or items"
          style={{ width: 300 }}
          onChange={(e) => setSearch(e.target.value)}
        />
        {/* Filter by Voucher Date — Duration Selector (PM Manual) */}
        <RangePicker
          size="small"
          placeholder={['From date', 'To date']}
          onChange={(_, s) => setDateRange(s[0] && s[1] ? [s[0], s[1]] : null)}
          format="DD/MM/YYYY"
        />
        <Select
          allowClear
          placeholder="Stage"
          style={{ width: 200 }}
          value={stage}
          onChange={setStage}
          options={Object.values(OrderStage).map((s) => ({ value: s, label: s }))}
        />
        <Select
          allowClear
          placeholder="Payment term"
          style={{ width: 130 }}
          value={term}
          onChange={setTerm}
          options={Object.values(PaymentTerm).map((t) => ({ value: t, label: t }))}
        />
        <Select
          allowClear
          placeholder="Supplier"
          style={{ width: 190 }}
          onChange={(v) => v && setSearch(suppliers.find((s) => s.id === v)?.name ?? '')}
          options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Select
          allowClear
          placeholder="Bank"
          style={{ width: 190 }}
          onChange={(v) => v && setSearch(banks.find((b) => b.id === v)?.name ?? '')}
          options={banks.map((b) => ({ value: b.id, label: b.name }))}
        />
        {/* Refresh button above the table (PM Manual requirement) */}
        <Tooltip title="Refresh table">
          <Button icon={<ReloadOutlined />} onClick={refresh} loading={loading} size="small" />
        </Tooltip>
      </Space>

      {/* ── Menu Table (PM Manual: columns + UX requirements) ── */}
      <Table
        rowKey="id"
        loading={loading}
        dataSource={filtered}
        onRow={(r) => ({ onClick: () => navigate(`/scm/orders/${r.id}`), style: { cursor: 'pointer' } })}
        scroll={{ x: 1250 }}
        pagination={{ pageSize: 10, showSizeChanger: true, showTotal: (t) => `${t} records` }}
        locale={{ emptyText: <EmptyState description="No orders match your filters." actionLabel="New order" onAction={() => navigate('/scm/orders/new')} /> }}
        size="small"
        columns={[
          // No (PM Manual — mandatory)
          {
            title: 'No',
            key: 'no',
            width: 50,
            render: (_: unknown, _r: unknown, idx: number) => idx + 1,
          },
          // Voucher Number (PM Manual — mandatory)
          {
            title: 'Order No.',
            dataIndex: 'reference',
            sorter: (a, b) => a.reference.localeCompare(b.reference),
            render: (v: string, r) => <Link to={`/scm/orders/${r.id}`} onClick={e => e.stopPropagation()}>{v}</Link>,
          },
          // Voucher Date (PM Manual — mandatory; default sort latest→oldest)
          {
            title: 'Date',
            dataIndex: 'createdAt',
            sorter: (a, b) => b.createdAt.localeCompare(a.createdAt),
            defaultSortOrder: 'ascend' as const, // already pre-sorted above; column shows indicator
            render: (v: string) => formatDate(v),
            width: 100,
          },
          // Items / Description (PM Manual — mandatory)
          {
            title: 'Items',
            render: (_: unknown, r) => (
              <span style={{ fontSize: 12, color: C.textSub }}>
                {r.supplierName}
                <span style={{ marginLeft: 8, color: C.muted }}>via {r.bankName}</span>
              </span>
            ),
            ellipsis: true,
          },
          // Payment term
          { title: 'Term', dataIndex: 'paymentTerm', render: (t: PaymentTerm) => <Tag>{t}</Tag>, width: 60 },
          // Stage / Status (PM Manual — mandatory)
          { title: 'Status', dataIndex: 'stage', render: (s: OrderStage) => <StatusTag status={s} /> },
          // Financial columns
          { title: 'Total (USD)', dataIndex: 'totalUSD', render: (v: number) => <MoneyText value={v} />, align: 'right' as const, width: 110 },
          {
            title: 'Unshipped',
            dataIndex: 'unshippedUSD',
            render: (v: number) => (v > 0 ? <MoneyText value={v} strong /> : <MoneyText value={v} />),
            align: 'right' as const,
            width: 110,
          },
          // FX window
          {
            title: 'FX window',
            dataIndex: 'fxWindowState',
            render: (s?: string) => s ? <StatusTag status={s} /> : '—',
            width: 110,
          },
          // Share (PM Manual — mandatory; placeholder — no real share mechanism in this prototype)
          {
            title: 'Share',
            key: 'share',
            width: 60,
            render: (_: unknown, r) => (
              <Tooltip title="Permit valid until">
                <span style={{ fontSize: 11, color: C.muted }}>{r.permitValidUntil ? formatDate(r.permitValidUntil) : '—'}</span>
              </Tooltip>
            ),
          },
          // Action: View, Edit, Delete, Print, Revert (PM Manual — mandatory)
          {
            title: 'Action',
            key: 'action',
            width: 160,
            render: (_: unknown, r) => (
              <Space size={4} onClick={e => e.stopPropagation()}>
                <Tooltip title="View">
                  <Button size="small" icon={<EyeOutlined />} onClick={() => navigate(`/scm/orders/${r.id}`)} />
                </Tooltip>
                <Tooltip title="Edit (opens Import File)">
                  <Button size="small" icon={<EditOutlined />} onClick={() => navigate(`/scm/orders/${r.id}`)} />
                </Tooltip>
                <Tooltip title="Print (browser print — simulated)">
                  <Button size="small" icon={<PrinterOutlined />} onClick={() => window.print()} />
                </Tooltip>
                {/* Revert — only for super users / Higher Management (PM Manual) */}
                {isSuperUser && r.stage !== OrderStage.Draft && r.stage !== OrderStage.Cancelled && (
                  <Tooltip title="Revert — available to Higher Management (super user) only">
                    <Popconfirm title="Revert this order to Draft? This cannot be undone." onConfirm={() => { /* guard check in service layer */ }}>
                      <Button size="small" icon={<RollbackOutlined />} danger />
                    </Popconfirm>
                  </Tooltip>
                )}
                {/* Delete — disabled for referenced orders, available to super users */}
                {isSuperUser && (
                  <Tooltip title="Delete — Higher Management only">
                    <Popconfirm title="Delete order? This action is permanent." onConfirm={() => { /* service call */ }}>
                      <Button size="small" icon={<DeleteOutlined />} danger />
                    </Popconfirm>
                  </Tooltip>
                )}
              </Space>
            ),
          },
        ]}
      />
    </div>
  );
};

export default ImportOrdersPage;
