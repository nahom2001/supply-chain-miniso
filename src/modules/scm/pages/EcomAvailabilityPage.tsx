/**
 * E-commerce Availability page — [Proposed], Section 10.
 * Per-SKU toggle + sync log. No changes to the real E-commerce app.
 */
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  App as AntApp,
} from 'antd';
import { CloudSyncOutlined, ReloadOutlined, SyncOutlined } from '@ant-design/icons';
import { listStock, toggleAvailableOnline, syncProductAvailability, type StockRow } from '../services/inventory';
import { useScmDb } from '../hooks/useScmDb';
import { useRole } from '../hooks/useRole';
import { formatDate } from '../utils/dates';
import { Role, SyncStatus } from '../domain/enums';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

const TS_FMT = (s?: string) => s ? formatDate(s) : '—';

const EcomAvailabilityPage: React.FC = () => {
  const db = useScmDb();
  const { role, roleLabel } = useRole();
  const { message } = AntApp.useApp();
  const [rows, setRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState<string | null>(null);

  const refresh = () => {
    setLoading(true);
    void listStock().then(r => { setRows(r); setLoading(false); });
  };
  useEffect(refresh, [db]);

  const canToggle = role === Role.OperationsManager || role === Role.Warehouse;

  const toggle = async (row: StockRow, val: boolean) => {
    setSyncing(row.stockItemId);
    const res = await toggleAvailableOnline(row.stockItemId, val, roleLabel);
    setSyncing(null);
    if (res.ok) message.success(res.message);
    else message.error(res.message);
  };

  const retry = async (row: StockRow) => {
    setSyncing(row.stockItemId);
    const res = await syncProductAvailability(row.stockItemId, roleLabel);
    setSyncing(null);
    if (res.ok) message.success(res.message);
    else message.warning(`Sync retry: ${res.message}`);
  };

  const online = rows.filter(r => r.availableOnline).length;
  const failing = rows.filter(r => r.syncStatus === SyncStatus.Failure).length;
  const pending = rows.filter(r => r.syncStatus === SyncStatus.Pending).length;

  return (
    <div>
      <PageHeader
        icon={<CloudSyncOutlined />}
        title="E-commerce Availability"
        description="[Proposed] Per-SKU availability toggle and sync status."
        stats={[
          { label: 'Published', value: online },
          { label: 'Sync failures', value: failing },
          { label: 'Pending sync', value: pending },
        ]}
      />

      <Alert type="info" showIcon style={{ marginBottom: 16 }}
        message="This module communicates with the E-commerce platform through a mock EcommerceSyncAdapter. No changes are made to the actual E-commerce app." />

      {failing > 0 && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }}
          message={`${failing} SKU(s) have failed sync. Click the retry button to re-attempt.`} />
      )}

      {/* Fix 4: out-of-stock online warning */}
      {rows.filter(r => r.availableOnline && r.available <= 0).map(r => (
        <Alert key={r.stockItemId} type="warning" showIcon style={{ marginBottom: 8 }}
          message={
            <span>
              <strong>{r.productName}</strong> @ {r.warehouseName} is published online but available stock is now <strong>0</strong>.
            </span>
          }
          action={
            <Button size="small" danger onClick={() => {
              void toggleAvailableOnline(r.stockItemId, false, 'System').then(res => {
                if (res.ok) message.success(`Unpublished ${r.productName}`);
                else message.error(res.message);
              });
            }}>Unpublish</Button>
          }
        />
      ))}

      <Space style={{ marginBottom: 12 }}>
        <Button icon={<ReloadOutlined />} onClick={refresh}>Refresh</Button>
      </Space>

      <Table size="small" loading={loading} rowKey="stockItemId" dataSource={rows}
        pagination={{ pageSize: 15 }} scroll={{ x: 900 }}
        columns={[
          { title: 'Product', dataIndex: 'productName', ellipsis: true,
            render: (v: string, r) => (
              <Space>
                <span>{v}</span>
                {r.held > 0 && <Tooltip title="Held stock cannot be published"><Tag color="warning">Held</Tag></Tooltip>}
              </Space>
            )},
          { title: 'SKU', dataIndex: 'sku', render: (v: string) => <Typography.Text code style={{ fontSize: 11 }}>{v}</Typography.Text> },
          { title: 'Warehouse', dataIndex: 'warehouseName' },
          { title: 'Available qty', dataIndex: 'available', align: 'right' as const,
            render: (v: number) => <Typography.Text strong style={{ color: v > 0 ? C.success : C.muted }}>{v}</Typography.Text> },
          { title: 'Held', dataIndex: 'held', align: 'right' as const,
            render: (v: number) => v > 0 ? <Tag color="warning">{v}</Tag> : <Typography.Text type="secondary">0</Typography.Text> },
          {
            title: 'Available online',
            dataIndex: 'availableOnline',
            render: (v: boolean, r) => {
              const isHeld = r.held > 0 && r.available <= 0;
              return (
                <Tooltip title={
                  !canToggle ? 'Ops Manager or Warehouse role required' :
                  isHeld ? 'Held stock cannot be published — release held stock first' :
                  r.available <= 0 && !v ? 'No available stock to publish' : ''
                }>
                  <Switch
                    checked={v}
                    disabled={!canToggle || isHeld || (r.available <= 0 && !v)}
                    loading={syncing === r.stockItemId}
                    onChange={val => toggle(r, val)}
                    checkedChildren="Online"
                    unCheckedChildren="Offline"
                  />
                </Tooltip>
              );
            },
          },
          {
            title: 'Sync status',
            dataIndex: 'syncStatus',
            render: (v: SyncStatus, r) => (
              <Space>
                <Badge status={v === SyncStatus.Success ? 'success' : v === SyncStatus.Failure ? 'error' : 'default'} />
                <Tag color={v === SyncStatus.Success ? 'success' : v === SyncStatus.Failure ? 'error' : 'default'}>{v}</Tag>
                {v === SyncStatus.Failure && canToggle && (
                  <Tooltip title="Retry sync">
                    <Button size="small" icon={<SyncOutlined spin={syncing === r.stockItemId} />}
                      onClick={() => retry(r)} loading={syncing === r.stockItemId} />
                  </Tooltip>
                )}
              </Space>
            ),
          },
          { title: 'Last synced', dataIndex: 'lastSyncedAt', render: TS_FMT },
        ]}
      />

      <Card size="small" title="EcommerceSyncAdapter (mock)" style={{ marginTop: 16 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Calls go through <Typography.Text code>MockEcommerceSyncAdapter.sync(productId, qty, available)</Typography.Text>.
          First attempt has a 20% simulated failure rate; second attempt always succeeds.
          Results are stored in the stock item's sync log. The real adapter interface only requires
          implementing <Typography.Text code>sync(productId, qty, available): Promise&lt;SyncResult&gt;</Typography.Text>.
        </Typography.Text>
      </Card>
    </div>
  );
};

export default EcomAvailabilityPage;
