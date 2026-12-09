/**
 * Warehouse Stock page — [Proposed], Section 10.
 */
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  App as AntApp,
} from 'antd';
import { FilterOutlined, ReloadOutlined, StockOutlined, SwapOutlined } from '@ant-design/icons';
import { listStock, listLots, listStockMovements, createTransfer, createAdjustment, type StockRow } from '../services/inventory';
import { syncProductAvailability, toggleAvailableOnline } from '../services/inventory';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import { formatDate } from '../utils/dates';
import { StockMovementType, SyncStatus, Role } from '../domain/enums';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

const syncColor = (s: SyncStatus) =>
  s === SyncStatus.Success ? 'success' : s === SyncStatus.Failure ? 'error' : 'default';

const WarehouseStockPage: React.FC = () => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();

  const [rows, setRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterWarehouse, setFilterWarehouse] = useState<string | undefined>();
  const [filterProduct, setFilterProduct] = useState<string | undefined>();
  const [drillDown, setDrillDown] = useState<StockRow | null>(null);
  const [lots, setLots] = useState<Awaited<ReturnType<typeof listLots>>>([]);
  const [movements, setMovements] = useState<Awaited<ReturnType<typeof listStockMovements>>>([]);
  const [transferModal, setTransferModal] = useState<StockRow | null>(null);
  const [adjModal, setAdjModal] = useState<StockRow | null>(null);
  const [transferForm] = Form.useForm();
  const [adjForm] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const refresh = () => {
    setLoading(true);
    void listStock().then(r => { setRows(r); setLoading(false); });
  };
  useEffect(refresh, [db]);

  const openDrillDown = (row: StockRow) => {
    setDrillDown(row);
    void listLots(row.productId, row.warehouseId).then(setLots);
    void listStockMovements(row.productId, row.warehouseId).then(setMovements);
  };

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    setSaving(true);
    const res = await fn();
    setSaving(false);
    if (res.ok) { message.success(res.message); setTransferModal(null); setAdjModal(null); refresh(); }
    else message.error(res.message);
  };

  const canAdjust = role === Role.HigherManagement || role === Role.Finance;
  const canTransfer = role === Role.Warehouse || role === Role.OperationsManager;
  const canSync = role === Role.OperationsManager || role === Role.Warehouse;

  const filtered = rows.filter(r =>
    (!filterWarehouse || r.warehouseId === filterWarehouse) &&
    (!filterProduct || r.productId === filterProduct)
  );

  const totals = {
    onHand: filtered.reduce((s, r) => s + r.onHand, 0),
    held: filtered.reduce((s, r) => s + r.held, 0),
    reserved: filtered.reduce((s, r) => s + r.reserved, 0),
    available: filtered.reduce((s, r) => s + r.available, 0),
    inTransit: filtered.reduce((s, r) => s + r.inTransit, 0),
  };

  return (
    <div>
      <PageHeader
        icon={<StockOutlined />}
        title="Warehouse Stock"
        description="[Proposed] On-hand, reserved, held and available stock per product."
        stats={[
          { label: 'On hand', value: totals.onHand },
          { label: 'Available', value: totals.available },
          { label: 'Held', value: totals.held },
        ]}
      />

      {/* Filters */}
      <Space style={{ marginBottom: 12 }} wrap>
        <FilterOutlined />
        <Select allowClear placeholder="All warehouses" style={{ width: 200 }} value={filterWarehouse}
          onChange={setFilterWarehouse}
          options={Object.values(db.warehouses).map(w => ({ value: w.id, label: w.name }))} />
        <Select allowClear placeholder="All products" style={{ width: 260 }} value={filterProduct}
          onChange={setFilterProduct} showSearch
          filterOption={(q, o) => !!o?.label?.toLowerCase().includes(q.toLowerCase())}
          options={Object.values(db.products).map(p => ({ value: p.id, label: p.description }))} />
        <Button icon={<ReloadOutlined />} onClick={refresh}>Refresh</Button>
      </Space>

      <Table size="small" loading={loading} rowKey="stockItemId" dataSource={filtered}
        scroll={{ x: 1100 }} pagination={{ pageSize: 15 }}
        onRow={r => ({ onClick: () => openDrillDown(r), style: { cursor: 'pointer' } })}
        columns={[
          { title: 'Product', dataIndex: 'productName', ellipsis: true, render: (v: string, r) => (
            <Space>
              <Typography.Text>{v}</Typography.Text>
              {r.cocRequired && <Tag style={{ fontSize: 10 }}>COC</Tag>}
            </Space>
          )},
          { title: 'SKU', dataIndex: 'sku', render: (v: string) => <Typography.Text code style={{ fontSize: 11 }}>{v}</Typography.Text> },
          { title: 'Warehouse', dataIndex: 'warehouseName' },
          { title: 'On hand', dataIndex: 'onHand', align: 'right' as const },
          { title: 'Reserved', dataIndex: 'reserved', align: 'right' as const,
            render: (v: number) => <Typography.Text type="secondary">{v}</Typography.Text> },
          { title: 'Held', dataIndex: 'held', align: 'right' as const,
            render: (v: number) => v > 0 ? <Tag color="warning">{v}</Tag> : <Typography.Text type="secondary">0</Typography.Text> },
          { title: 'In transit', dataIndex: 'inTransit', align: 'right' as const,
            render: (v: number) => <Typography.Text type="secondary">{v}</Typography.Text> },
          { title: 'Available', dataIndex: 'available', align: 'right' as const,
            render: (v: number) => <Typography.Text strong style={{ color: v > 0 ? C.success : C.muted }}>{v}</Typography.Text> },
          { title: 'Online', dataIndex: 'availableOnline',
            render: (v: boolean, r) => (
              <Tooltip title={!canSync ? 'Only Ops/Warehouse can toggle' : v ? 'Click to remove from E-commerce' : 'Click to publish to E-commerce'}>
                <Button size="small" type={v ? 'primary' : 'default'}
                  disabled={!canSync}
                  onClick={e => {
                    e.stopPropagation();
                    void run(() => toggleAvailableOnline(r.stockItemId, !v, roleLabel));
                  }}>
                  {v ? 'Online' : 'Offline'}
                </Button>
              </Tooltip>
            )},
          { title: 'Sync', dataIndex: 'syncStatus',
            render: (v: SyncStatus, r) => (
              <Space>
                <Badge status={syncColor(v)} />
                <Tooltip title={v === SyncStatus.Failure ? 'Sync failed — click to retry' : undefined}>
                  <Tag color={v === SyncStatus.Success ? 'success' : v === SyncStatus.Failure ? 'error' : 'default'}
                    style={{ cursor: v === SyncStatus.Failure ? 'pointer' : undefined }}
                    onClick={e => {
                      e.stopPropagation();
                      if (v === SyncStatus.Failure && canSync)
                        void run(() => syncProductAvailability(r.stockItemId, roleLabel));
                    }}>
                    {v}
                  </Tag>
                </Tooltip>
              </Space>
            )},
          { title: '', render: (_: unknown, r) => (
            <Space onClick={e => e.stopPropagation()}>
              <Tooltip title={!canTransfer ? 'Warehouse / Ops role required' : 'Transfer to another warehouse'}>
                <Button size="small" icon={<SwapOutlined />} disabled={!canTransfer}
                  onClick={() => { setTransferModal(r); transferForm.resetFields(); }}>Transfer</Button>
              </Tooltip>
              <Tooltip title={!canAdjust ? 'Finance / Higher Management required' : 'Stock adjustment'}>
                <Button size="small" disabled={!canAdjust}
                  onClick={() => { setAdjModal(r); adjForm.resetFields(); }}>Adjust</Button>
              </Tooltip>
            </Space>
          )},
        ]}
      />

      {/* Drill-down drawer */}
      <Drawer
        title={`${drillDown?.productName ?? ''} @ ${drillDown?.warehouseName ?? ''}`}
        open={!!drillDown}
        onClose={() => setDrillDown(null)}
        width={640}
      >
        {drillDown && (
          <>
            <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
              <Descriptions.Item label="On hand">{drillDown.onHand}</Descriptions.Item>
              <Descriptions.Item label="Reserved">{drillDown.reserved}</Descriptions.Item>
              <Descriptions.Item label="Held">{drillDown.held}</Descriptions.Item>
              <Descriptions.Item label="In transit">{drillDown.inTransit}</Descriptions.Item>
              <Descriptions.Item label="Available"><strong style={{ color: C.success }}>{drillDown.available}</strong></Descriptions.Item>
              <Descriptions.Item label="Sync">{formatDate(drillDown.lastSyncedAt)} <Tag color={syncColor(drillDown.syncStatus)}>{drillDown.syncStatus}</Tag></Descriptions.Item>
            </Descriptions>

            <Typography.Title level={5}>Stock lots</Typography.Title>
            <Table size="small" pagination={false} rowKey="id" dataSource={lots}
              columns={[
                { title: 'GRN', dataIndex: 'grnId' },
                { title: 'Received', dataIndex: 'receivedDate', render: (v: string) => formatDate(v) },
                { title: 'Qty', dataIndex: 'qtyReceived', align: 'right' as const },
                { title: 'Damaged', dataIndex: 'qtyDamaged', align: 'right' as const },
                { title: 'Held', dataIndex: 'held', render: (v: boolean, r) => v ? <Tag color="warning">{r.holdReason ?? 'Held'}</Tag> : '—' },
              ]}
            />
            <Typography.Title level={5} style={{ marginTop: 16 }}>Movements</Typography.Title>
            <Table size="small" pagination={{ pageSize: 8 }} rowKey="id" dataSource={movements}
              columns={[
                { title: 'Date', dataIndex: 'date', render: (v: string) => formatDate(v) },
                { title: 'Type', dataIndex: 'type', render: (v: StockMovementType) => <Tag>{v}</Tag> },
                { title: 'Ref', dataIndex: 'ref' },
                { title: 'Qty', dataIndex: 'qty', align: 'right' as const,
                  render: (v: number) => <span style={{ color: v > 0 ? C.success : C.error }}>{v > 0 ? `+${v}` : v}</span> },
                { title: 'Reason', dataIndex: 'reasonCode', render: (v?: string) => v ?? '—' },
              ]}
            />
          </>
        )}
      </Drawer>

      {/* Transfer modal */}
      <Modal title="Transfer stock" open={!!transferModal} onCancel={() => setTransferModal(null)}
        footer={[<Button key="c" onClick={() => setTransferModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await transferForm.validateFields();
            await run(() => createTransfer(transferModal!.productId, transferModal!.warehouseId, v.toWarehouse as string, v.qty as number, roleLabel));
          }}>Transfer</Button>]}>
        <Typography.Text>From: <strong>{transferModal?.warehouseName}</strong> (available: <strong>{transferModal?.available}</strong> units)</Typography.Text>
        <Form form={transferForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item name="toWarehouse" label="To warehouse" rules={[{ required: true }]}>
            <Select options={Object.values(db.warehouses)
              .filter(w => w.id !== transferModal?.warehouseId)
              .map(w => ({ value: w.id, label: w.name }))} />
          </Form.Item>
          <Form.Item name="qty" label="Quantity" rules={[{ required: true }]}>
            <InputNumber min={1} max={transferModal?.available} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Adjustment modal */}
      <Modal title="Stock adjustment" open={!!adjModal} onCancel={() => setAdjModal(null)}
        footer={[<Button key="c" onClick={() => setAdjModal(null)}>Cancel</Button>,
          <Button key="s" type="primary" loading={saving} onClick={async () => {
            const v = await adjForm.validateFields();
            await run(() => createAdjustment(adjModal!.productId, adjModal!.warehouseId, v.qty as number, v.reason as string, v.approvedBy as string, roleLabel));
          }}>Submit</Button>]}>
        <Alert type="warning" showIcon style={{ marginBottom: 12 }}
          message="Adjustments require Finance or Higher Management approval." />
        <Typography.Text>Product: <strong>{adjModal?.productName}</strong> @ {adjModal?.warehouseName} (on hand: {adjModal?.onHand})</Typography.Text>
        <Form form={adjForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item name="qty" label="Adjustment quantity (positive = add, negative = remove)" rules={[{ required: true }]}>
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="reason" label="Reason code" rules={[{ required: true }]}>
            <Select options={['Damage', 'Count discrepancy', 'Return', 'Write-off', 'Other'].map(v => ({ value: v, label: v }))} />
          </Form.Item>
          <Form.Item name="approvedBy" label="Approved by (Finance / Higher Management)" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default WarehouseStockPage;
