/**
 * Stock Movements ledger — [Proposed], Section 10.
 */
import React, { useEffect, useState } from 'react';
import { Select, Space, Table, Tag, Typography } from 'antd';
import { HistoryOutlined } from '@ant-design/icons';
import { listStockMovements } from '../services/inventory';
import { useScmDb } from '../hooks/useScmDb';
import { formatDate } from '../utils/dates';
import { StockMovementType } from '../domain/enums';
import type { StockMovement } from '../domain/types';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

const TYPE_COLORS: Record<StockMovementType, string> = {
  [StockMovementType.Receipt]: 'success',
  [StockMovementType.Transfer]: 'processing',
  [StockMovementType.Adjustment]: 'warning',
  [StockMovementType.Reservation]: 'default',
  [StockMovementType.Release]: 'default',
};

const StockMovementsPage: React.FC = () => {
  const db = useScmDb();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterProduct, setFilterProduct] = useState<string | undefined>();
  const [filterWarehouse, setFilterWarehouse] = useState<string | undefined>();
  const [filterType, setFilterType] = useState<StockMovementType | undefined>();

  useEffect(() => {
    setLoading(true);
    void listStockMovements(filterProduct, filterWarehouse).then(m => { setMovements(m); setLoading(false); });
  }, [db, filterProduct, filterWarehouse]);

  const filtered = filterType ? movements.filter(m => m.type === filterType) : movements;

  const totals = {
    receipts: movements.filter(m => m.type === StockMovementType.Receipt).reduce((s, m) => s + m.qty, 0),
    adjustments: movements.filter(m => m.type === StockMovementType.Adjustment).length,
    transfers: movements.filter(m => m.type === StockMovementType.Transfer && m.qty > 0).length,
  };

  return (
    <div>
      <PageHeader
        icon={<HistoryOutlined />}
        title="Stock Movements"
        description="[Proposed] Full ledger of receipts, transfers, adjustments and reservations."
        stats={[
          { label: 'Total movements', value: movements.length },
          { label: 'Total received', value: `+${totals.receipts}` },
          { label: 'Adjustments', value: totals.adjustments },
        ]}
      />

      <Space style={{ marginBottom: 12 }} wrap>
        <Select allowClear placeholder="All products" style={{ width: 260 }} value={filterProduct}
          onChange={setFilterProduct} showSearch
          filterOption={(q, o) => !!o?.label?.toLowerCase().includes(q.toLowerCase())}
          options={Object.values(db.products).map(p => ({ value: p.id, label: p.description }))} />
        <Select allowClear placeholder="All warehouses" style={{ width: 200 }} value={filterWarehouse}
          onChange={setFilterWarehouse}
          options={Object.values(db.warehouses).map(w => ({ value: w.id, label: w.name }))} />
        <Select allowClear placeholder="All types" style={{ width: 160 }} value={filterType}
          onChange={v => setFilterType(v as StockMovementType | undefined)}
          options={Object.values(StockMovementType).map(t => ({ value: t, label: t }))} />
      </Space>

      <Table size="small" loading={loading} rowKey="id" dataSource={filtered}
        pagination={{ pageSize: 20 }} scroll={{ x: 900 }}
        columns={[
          { title: 'Date', dataIndex: 'date', render: (v: string) => formatDate(v), sorter: (a, b) => b.date.localeCompare(a.date) },
          { title: 'Type', dataIndex: 'type', render: (v: StockMovementType) => <Tag color={TYPE_COLORS[v]}>{v}</Tag> },
          { title: 'Product', dataIndex: 'productId', render: (v: string) => db.products[v]?.description ?? v, ellipsis: true },
          { title: 'Warehouse', dataIndex: 'warehouseId', render: (v: string) => db.warehouses[v]?.name ?? v },
          { title: 'Qty', dataIndex: 'qty', align: 'right' as const,
            render: (v: number) => <Typography.Text strong style={{ color: v > 0 ? C.success : C.error }}>{v > 0 ? `+${v}` : v}</Typography.Text> },
          { title: 'Reference', dataIndex: 'ref' },
          { title: 'Reason', dataIndex: 'reasonCode', render: (v?: string) => v ?? '—' },
          { title: 'Approval', render: (_: unknown, r) => r.approval ? `${r.approval.by} (${formatDate(r.approval.date)})` : '—' },
        ]}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: 8, fontSize: 12 }}>
        Reservation and Release entries are injected by the E-commerce platform (read-only, mock).
      </Typography.Paragraph>
    </div>
  );
};

export default StockMovementsPage;
