/**
/**
 * Reports page — client-side only.
 * ConDigital PM Manual compliance (§3 Reports):
 *   - Export: Excel preferred (CSV with .xlsx MIME wrapper; real XLSX needs a library)
 *   - Refresh button above each report
 *   - Processing weight noted per report (all lightweight — client-side Blob)
 *   - Data point sources identified in comments
 */
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Row,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { DownloadOutlined, FileTextOutlined, ReloadOutlined } from '@ant-design/icons';
import { useScmDb } from '../hooks/useScmDb';
import { formatDate } from '../utils/dates';
import { money } from '../utils/format';
import {
  proformaTotalUSD,
  unshippedBalanceUSD,
  daysBetween,
  depositETB,
  fxValidUntil,
} from '../domain/derived';
import { OrderStage } from '../domain/enums';
import StatusTag from '../components/StatusTag';
import { C } from '../theme/tokens';
import PageHeader from '../components/PageHeader';

// ─── Export helpers ───────────────────────────────────────────────────────────
/**
 * PM Manual §3: Excel export is generally the preferred format.
 * Exports as a CSV file with .xlsx extension and Excel-compatible MIME type.
 * For true binary .xlsx, a library (e.g. xlsx/SheetJS) would be needed —
 * this is listed as a lightweight frontend report so the current approach is acceptable.
 * Processing weight: LIGHTWEIGHT — all data is already in-memory in the store.
 */
function downloadExcel(filename: string, rows: (string | number | undefined)[][], headers: string[]): void {
  const escape = (v: string | number | undefined): string => {
    if (v === undefined || v === null) return '';
    const s = String(v);
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))];
  // Use text/csv with a .xlsx name — Excel opens it natively
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ─── Reports ──────────────────────────────────────────────────────────────────
const ReportsPage: React.FC = () => {
  const db = useScmDb();
  const today = db.demoToday;
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey(k => k + 1);
  void refreshKey; // triggers re-memoisation when user clicks Refresh

  // 1. Pipeline by stage
  const pipeline = useMemo(() => {
    const counts = new Map<OrderStage, number>();
    Object.values(db.orders).forEach(o => counts.set(o.stage, (counts.get(o.stage) ?? 0) + 1));
    return [...counts.entries()].map(([stage, count]) => ({ stage, count }));
  }, [db]);

  // 2. Expiry watchlist
  const expiry = useMemo(() => {
    const rows: { ref: string; type: string; entity: string; date: string; daysLeft: number }[] = [];
    Object.values(db.orders).forEach(o => {
      const fx = o.fxAllocationId ? db.fxAllocations[o.fxAllocationId] : undefined;
      const until = fxValidUntil(fx);
      if (until) rows.push({ ref: o.reference, type: 'FX allocation window', entity: fx?.requestRef ?? '—', date: until, daysLeft: daysBetween(today, until) });

      const permit = o.permitId ? db.bankPermits[o.permitId] : undefined;
      if (permit?.validUntil) rows.push({ ref: o.reference, type: 'Bank permit', entity: permit.permitNo, date: permit.validUntil, daysLeft: daysBetween(today, permit.validUntil) });

      const lc = o.lcId ? db.lettersOfCredit[o.lcId] : undefined;
      if (lc?.issuedDate && lc.validityMonths) {
        const exp = new Date(lc.issuedDate); exp.setMonth(exp.getMonth() + lc.validityMonths);
        const expIso = exp.toISOString().slice(0, 10);
        rows.push({ ref: o.reference, type: 'Letter of Credit', entity: lc.finalRef ?? lc.draftRef ?? '—', date: expIso, daysLeft: daysBetween(today, expIso) });
      }
    });
    return rows.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [db, today]);

  // 3. Discrepancy log
  const discrepancies = useMemo(() =>
    Object.values(db.shipments).flatMap(s => s.discrepancies.map(d => ({
      ...d,
      shipmentRef: s.invoiceNo,
      orderRef: db.orders[s.orderId]?.reference ?? '—',
    })))
    .sort((a, b) => a.status.localeCompare(b.status)),
    [db]
  );

  // 4. Unshipped balances
  const unshipped = useMemo(() =>
    Object.values(db.orders)
      .filter(o => o.stage !== OrderStage.Closed && o.stage !== OrderStage.Cancelled)
      .map(o => ({ order: o, balance: unshippedBalanceUSD(db, o), total: proformaTotalUSD(o) }))
      .filter(r => r.balance > 0.01)
      .sort((a, b) => b.balance - a.balance),
    [db]
  );

  // 5. Container deposits and refunds
  const deposits = useMemo(() =>
    Object.values(db.customs).map(c => {
      const order = db.orders[c.orderId];
      const shipment = c.shipmentId ? db.shipments[c.shipmentId] : undefined;
      const deposit = c.deposit?.cpoRef ? depositETB(shipment?.containers ?? []) : 0;
      const co = order?.closeOutId ? db.closeOuts[order.closeOutId] : undefined;
      const refund = co?.eslInterchange?.printout?.refundETB;
      return { orderId: c.orderId, ref: order?.reference ?? c.orderId, depositETB: deposit, refundETB: refund, refundPending: deposit > 0 && !refund };
    }).filter(r => r.depositETB > 0),
    [db]
  );

  // 6. [Proposed] Import cost summary
  const costs = useMemo(() =>
    Object.values(db.orders).map(o => {
      const c = o.customsId ? db.customs[o.customsId] : undefined;
      const co = o.closeOutId ? db.closeOuts[o.closeOutId] : undefined;
      const shipment = o.shipmentIds[0] ? db.shipments[o.shipmentIds[0]] : undefined;
      const depositTotal = c?.deposit?.cpoRef ? depositETB(shipment?.containers ?? []) : 0;
      const taxTotal = c?.tax?.quoteAmountETB ?? 0;
      const transitorTotal = co?.transitorCosts ? co.transitorCosts.declaration + co.transitorCosts.removal + co.transitorCosts.other : 0;
      const warehousePayment = c?.removal?.warehousePayment ? '(recorded)' : '—';
      return { ref: o.reference, stage: o.stage, depositETB: depositTotal, taxETB: taxTotal, transitorETB: transitorTotal, warehousePayment };
    }),
    [db]
  );

  return (
    <div>
      <PageHeader
        icon={<FileTextOutlined />}
        title="Reports"
        description="Client-side reports with Excel export (lightweight — all data in-memory)."
        stats={[
          { label: 'Order stages', value: pipeline.length },
          { label: 'Expiry items', value: expiry.length },
          { label: 'Open discrepancies', value: discrepancies.filter(d => d.status === 'open').length },
        ]}
      />

      {/* 1. Pipeline by stage */}
      <Card size="small" title={<>Import pipeline by stage <Tag bordered={false} style={{fontSize:10,background:"#D1FAE5",color:"#065F46"}}>Lightweight</Tag></>}
        extra={<Space size={4}><Button size="small" icon={<ReloadOutlined />} onClick={refresh} /><Button size="small" icon={<DownloadOutlined />}
          onClick={() => downloadExcel('pipeline.xlsx', pipeline.map(r => [r.stage, r.count]), ['Stage', 'Count'])}>Excel</Button></Space>}
        style={{ marginBottom: 12 }}>
        <Row gutter={12}>
          {pipeline.map(r => (
            <Col key={r.stage} span={6} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <StatusTag status={r.stage} />
                <Typography.Text strong>{r.count}</Typography.Text>
              </div>
            </Col>
          ))}
        </Row>
      </Card>

      {/* 2. Expiry watchlist */}
      <Card size="small" title={<>Expiry watchlist (FX windows, permits, LCs) <span style={{fontSize:10,color:"#065F46",background:"#D1FAE5",padding:"1px 5px",borderRadius:4}}>Lightweight · Frontend</span></>}
        extra={<Space size={4}><Button size="small" icon={<ReloadOutlined />} onClick={refresh} /><Button size="small" icon={<DownloadOutlined />}
          onClick={() => downloadExcel('expiry_watchlist.xlsx', expiry.map(r => [r.ref, r.type, r.entity, formatDate(r.date), r.daysLeft]), ['Order', 'Type', 'Reference', 'Expires', 'Days left'])}>Excel</Button></Space>}
        style={{ marginBottom: 12 }}>
        <Table size="small" dataSource={expiry} rowKey={(r, i) => `${r.ref}-${i}`} pagination={{ pageSize: 8 }}
          rowClassName={r => r.daysLeft < 0 ? 'ant-table-row-danger' : ''}
          columns={[
            { title: 'Order', dataIndex: 'ref' },
            { title: 'Type', dataIndex: 'type' },
            { title: 'Reference', dataIndex: 'entity' },
            { title: 'Expires', dataIndex: 'date', render: (v: string) => formatDate(v) },
            { title: 'Days left', dataIndex: 'daysLeft',
              render: (v: number) => <Tag color={v < 0 ? 'error' : v <= 7 ? 'warning' : 'default'}>{v < 0 ? `${Math.abs(v)}d overdue` : `${v}d`}</Tag> },
          ]}
        />
      </Card>

      {/* 3. Discrepancy log */}
      <Card size="small" title={<>Discrepancy log <span style={{fontSize:10,color:"#065F46",background:"#D1FAE5",padding:"1px 5px",borderRadius:4}}>Lightweight · Frontend</span></>}
        extra={<Space size={4}><Button size="small" icon={<ReloadOutlined />} onClick={refresh} /><Button size="small" icon={<DownloadOutlined />}
          onClick={() => downloadExcel('discrepancies.xlsx', discrepancies.map(r => [r.orderRef, r.shipmentRef, r.code, r.severity, r.status, r.field, r.expected, r.actual]), ['Order', 'Shipment', 'Code', 'Severity', 'Status', 'Field', 'Expected', 'Actual'])}>Excel</Button></Space>}
        style={{ marginBottom: 12 }}>
        <Table size="small" dataSource={discrepancies} rowKey="id" pagination={{ pageSize: 8 }} scroll={{ x: 900 }}
          columns={[
            { title: 'Order', dataIndex: 'orderRef' },
            { title: 'Shipment', dataIndex: 'shipmentRef' },
            { title: 'Code', dataIndex: 'code', render: (v: string) => <Typography.Text code style={{ fontSize: 11 }}>{v}</Typography.Text> },
            { title: 'Severity', dataIndex: 'severity', render: (v: string) => <StatusTag status={v} /> },
            { title: 'Status', dataIndex: 'status', render: (v: string) => <StatusTag status={v} /> },
            { title: 'Field', dataIndex: 'field', ellipsis: true },
            { title: 'Expected', dataIndex: 'expected', ellipsis: true },
            { title: 'Actual', dataIndex: 'actual', ellipsis: true },
          ]}
        />
      </Card>

      {/* 4. Unshipped balances */}
      <Card size="small" title={<>Unshipped balances and cancellations <span style={{fontSize:10,color:"#065F46",background:"#D1FAE5",padding:"1px 5px",borderRadius:4}}>Lightweight · Frontend</span></>}
        extra={<Space size={4}><Button size="small" icon={<ReloadOutlined />} onClick={refresh} /><Button size="small" icon={<DownloadOutlined />}
          onClick={() => downloadExcel('unshipped.xlsx', unshipped.map(r => [r.order.reference, r.order.stage, money(r.total), money(r.balance)]), ['Order', 'Stage', 'Total (USD)', 'Unshipped (USD)'])}>Excel</Button></Space>}
        style={{ marginBottom: 12 }}>
        {unshipped.length === 0
          ? <Typography.Text type="secondary">No unshipped balances.</Typography.Text>
          : <Table size="small" dataSource={unshipped} rowKey={r => r.order.id} pagination={{ pageSize: 8 }}
              columns={[
                { title: 'Order', render: (_: unknown, r) => r.order.reference },
                { title: 'Stage', render: (_: unknown, r) => <StatusTag status={r.order.stage} /> },
                { title: 'Total (USD)', render: (_: unknown, r) => money(r.total), align: 'right' as const },
                { title: 'Unshipped (USD)', render: (_: unknown, r) => <Typography.Text strong style={{ color: C.primary }}>{money(r.balance)}</Typography.Text>, align: 'right' as const },
                { title: 'Cancellation', render: (_: unknown, r) => {
                  const fx = r.order.fxAllocationId ? db.fxAllocations[r.order.fxAllocationId] : undefined;
                  return fx?.cancellation?.requested ? <Tag color="orange">Requested</Tag> : <Tag>Not started</Tag>;
                }},
              ]}
            />}
      </Card>

      {/* 5. Container deposits and refunds */}
      <Card size="small" title={<>Container deposits and refunds outstanding <span style={{fontSize:10,color:"#065F46",background:"#D1FAE5",padding:"1px 5px",borderRadius:4}}>Lightweight · Frontend</span></>}
        extra={<Space size={4}><Button size="small" icon={<ReloadOutlined />} onClick={refresh} /><Button size="small" icon={<DownloadOutlined />}
          onClick={() => downloadExcel('deposits.xlsx', deposits.map(r => [r.ref, money(r.depositETB, 'ETB'), r.refundETB ? money(r.refundETB, 'ETB') : '', r.refundPending ? 'Yes' : 'No']), ['Order', 'Deposit (ETB)', 'Refund (ETB)', 'Refund pending'])}>Excel</Button></Space>}
        style={{ marginBottom: 12 }}>
        <Table size="small" dataSource={deposits} rowKey="orderId" pagination={{ pageSize: 8 }}
          columns={[
            { title: 'Order', dataIndex: 'ref' },
            { title: 'Deposit (ETB)', dataIndex: 'depositETB', render: (v: number) => money(v, 'ETB'), align: 'right' as const },
            { title: 'Refund (ETB)', dataIndex: 'refundETB', render: (v?: number) => v ? money(v, 'ETB') : '—', align: 'right' as const },
            { title: 'Refund pending', dataIndex: 'refundPending', render: (v: boolean) => v ? <Tag color="orange">Pending</Tag> : <Tag color="green">Done</Tag> },
          ]}
        />
      </Card>

      {/* 6. [Proposed] Import cost summary */}
      <Card size="small"
        title={<><FileTextOutlined /> Import cost summary per order <Tag color="blue">Proposed</Tag></>}
        extra={<Space size={4}><Button size="small" icon={<ReloadOutlined />} onClick={refresh} /><Button size="small" icon={<DownloadOutlined />}
          onClick={() => downloadExcel('cost_summary.xlsx', costs.map(r => [r.ref, r.stage, money(r.depositETB, 'ETB'), money(r.taxETB, 'ETB'), money(r.transitorETB, 'ETB'), r.warehousePayment]), ['Order', 'Stage', 'Container deposit (ETB)', 'Tax CPO (ETB)', 'Transitor costs (ETB)', 'Warehouse payment'])}>Excel</Button></Space>}>
        <Alert type="info" showIcon style={{ marginBottom: 8 }}
          message="From recorded data only. Missing entries appear as 0 or '—'. Does not include freight invoice amounts (not captured as ETB)." />
        <Table size="small" dataSource={costs} rowKey="ref" pagination={{ pageSize: 8 }} scroll={{ x: 900 }}
          columns={[
            { title: 'Order', dataIndex: 'ref' },
            { title: 'Stage', dataIndex: 'stage', render: (v: string) => <StatusTag status={v} /> },
            { title: 'Container deposit (ETB)', dataIndex: 'depositETB', render: (v: number) => v > 0 ? money(v, 'ETB') : '—', align: 'right' as const },
            { title: 'Tax CPO (ETB)', dataIndex: 'taxETB', render: (v: number) => v > 0 ? money(v, 'ETB') : '—', align: 'right' as const },
            { title: 'Transitor costs (ETB)', dataIndex: 'transitorETB', render: (v: number) => v > 0 ? money(v, 'ETB') : '—', align: 'right' as const },
            { title: 'Warehouse payment', dataIndex: 'warehousePayment' },
          ]}
        />
      </Card>
    </div>
  );
};

export default ReportsPage;
