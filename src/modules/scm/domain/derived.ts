import { SCM_CONFIG } from './config';
import { FxAllocationState, OrderStage, PaymentTerm } from './enums';
import type {
  BankPermit,
  Container,
  FxAllocation,
  ImportOrder,
  ProformaLine,
  ScmDb,
  Shipment,
} from './types';

// ---------------------------------------------------------------------------
// Pure date helpers (no "today" dependency — safe to call anywhere)
// ---------------------------------------------------------------------------

export function daysBetween(from: string, to: string): number {
  const a = new Date(from + 'T00:00:00').getTime();
  const b = new Date(to + 'T00:00:00').getTime();
  return Math.round((b - a) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonths(iso: string, months: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Proforma / order figures
// ---------------------------------------------------------------------------

export const lineAmountUSD = (l: ProformaLine): number => l.qty * l.unitPriceUSD;

export const proformaTotalUSD = (order: ImportOrder): number =>
  order.proforma.lines.reduce((s, l) => s + lineAmountUSD(l), 0);

export function shippedQtyForLine(db: ScmDb, order: ImportOrder, proformaLineId: string): number {
  return order.shipmentIds
    .map((id) => db.shipments[id])
    .filter((s): s is Shipment => !!s)
    .reduce((s, sh) => s + (sh.lines.find((l) => l.proformaLineId === proformaLineId)?.qty ?? 0), 0);
}

export function remainingForLine(db: ScmDb, order: ImportOrder, line: ProformaLine): number {
  return line.qty - shippedQtyForLine(db, order, line.id);
}

export function shippedValueUSD(db: ScmDb, order: ImportOrder): number {
  return order.shipmentIds
    .map((id) => db.shipments[id])
    .filter((s): s is Shipment => !!s)
    .reduce((s, sh) => s + sh.lines.reduce((t, l) => t + l.qty * l.unitPriceUSD, 0), 0);
}

export const unshippedBalanceUSD = (db: ScmDb, order: ImportOrder): number =>
  proformaTotalUSD(order) - shippedValueUSD(db, order);

/** Proforma lines not covered by any permit (info-level warning, GAP-20). */
export function uncoveredLines(db: ScmDb, order: ImportOrder): ProformaLine[] {
  const permits = [order.permitId]
    .filter((id): id is string => !!id)
    .map((id) => db.bankPermits[id])
    .filter((p): p is BankPermit => !!p);
  const covered = new Set(permits.flatMap((p) => p.coveredLineIds));
  return order.proforma.lines.filter((l) => !covered.has(l.id));
}

/** Sum of permit coverage for the shipment's lines (line-scoped, GAP-20). */
export function permitCoverageForShipment(db: ScmDb, order: ImportOrder, shipment: Shipment): number {
  const permit = order.permitId ? db.bankPermits[order.permitId] : undefined;
  if (!permit) return 0;
  const coveredLineIds = new Set(permit.coveredLineIds);
  const proformaLines = new Map(order.proforma.lines.map((l) => [l.id, l]));
  return shipment.lines
    .filter((l) => coveredLineIds.has(l.proformaLineId))
    .reduce((s, l) => s + l.qty * (proformaLines.get(l.proformaLineId)?.unitPriceUSD ?? l.unitPriceUSD), 0);
}

export const shipmentValueUSD = (shipment: Shipment): number =>
  shipment.lines.reduce((s, l) => s + l.qty * l.unitPriceUSD, 0);

// ---------------------------------------------------------------------------
// FX allocation — take `today` as a param so the demo date drives everything
// ---------------------------------------------------------------------------

export function fxOf(db: ScmDb, order: ImportOrder): FxAllocation | undefined {
  return order.fxAllocationId ? db.fxAllocations[order.fxAllocationId] : undefined;
}

export function fxValidUntil(fx: FxAllocation | undefined): string | undefined {
  if (!fx?.approval?.date) return undefined;
  return addDays(fx.approval.date, SCM_CONFIG.FX_ALLOCATION_DAYS);
}

/** Pass `today` from `scmStore.getToday()` or `db.demoToday`. */
export function fxAllocationState(fx: FxAllocation | undefined, today: string): FxAllocationState | undefined {
  const until = fxValidUntil(fx);
  if (!until) return undefined;
  const daysLeft = daysBetween(today, until);
  if (daysLeft < 0) return FxAllocationState.Expired;
  if (daysLeft <= SCM_CONFIG.FX_WARNING_DAYS) return FxAllocationState.ExpiringSoon;
  return FxAllocationState.Active;
}

// ---------------------------------------------------------------------------
// Containers & deposits
// ---------------------------------------------------------------------------

export function depositETB(containers: Container[]): number {
  return containers.reduce((s, c) => s + (SCM_CONFIG.DEPOSIT_ETB[c.type] ?? 0), 0);
}

export const containerTotals = (containers: Container[]) => ({
  cartons: containers.reduce((s, c) => s + c.cartons, 0),
  netKg: containers.reduce((s, c) => s + c.netKg, 0),
  grossKg: containers.reduce((s, c) => s + c.grossKg, 0),
  cbm: Math.round(containers.reduce((s, c) => s + c.cbm, 0) * 100) / 100,
});

// ---------------------------------------------------------------------------
// Insurance
// ---------------------------------------------------------------------------

export function insuranceSumInsured(etbEquivalent: number, contingencyPct: number): number {
  return etbEquivalent * (1 + contingencyPct / 100);
}

// ---------------------------------------------------------------------------
// Stage helpers
// ---------------------------------------------------------------------------

export const STAGE_SEQUENCE: OrderStage[] = [
  OrderStage.Draft, OrderStage.PendingMgmtApproval, OrderStage.Approved,
  OrderStage.FxRequested, OrderStage.MarginRequested, OrderStage.FxApproved,
  OrderStage.FxRegisteredEsw, OrderStage.InsuranceRequested, OrderStage.InsuranceApproved,
  OrderStage.PermitRequested, OrderStage.PermitApproved,
  OrderStage.CadPermitSent, OrderStage.LcDraftWithBeneficiary, OrderStage.LcCorrections,
  OrderStage.FinalLcIssued, OrderStage.LcSent,
  OrderStage.AwaitingShipment, OrderStage.PartiallyShipped, OrderStage.FullyShipped,
  OrderStage.BalanceCancellationRequested, OrderStage.Closed,
];

export function isShipmentStage(stage: OrderStage): boolean {
  return stage === OrderStage.AwaitingShipment || stage === OrderStage.PartiallyShipped
    || stage === OrderStage.FullyShipped || stage === OrderStage.BalanceCancellationRequested;
}

/** In-transit qty per productId — derived from open shipments (never stored). */
export function derivedInTransitByProduct(db: ScmDb): Map<string, number> {
  const TERMINAL = new Set([
    'Received (GRN)', 'Finance Close-out', 'Deposit Refund Pending', 'Closed',
  ]);
  const result = new Map<string, number>();
  Object.values(db.shipments).forEach((s) => {
    if (TERMINAL.has(s.status)) return;
    const order = db.orders[s.orderId];
    if (!order) return;
    s.lines.forEach((l) => {
      const proformaLine = order.proforma.lines.find((pl) => pl.id === l.proformaLineId);
      if (!proformaLine) return;
      result.set(proformaLine.productId, (result.get(proformaLine.productId) ?? 0) + l.qty);
    });
  });
  return result;
}

/** Available to sell for a StockItem — always derived. */
export function availableToSell(item: { onHand: number; reserved: number; held: number }): number {
  return Math.max(0, item.onHand - item.reserved - item.held);
}

export function validatePaymentTerm(term: PaymentTerm, totalUSD: number): { ok: boolean; reason?: string } {
  if (term === PaymentTerm.TT && totalUSD > SCM_CONFIG.TT_CAP_USD) {
    return { ok: false, reason: `TT advance payment cannot exceed USD ${SCM_CONFIG.TT_CAP_USD.toLocaleString('en-US')} (proforma total USD ${totalUSD.toLocaleString('en-US')}).` };
  }
  return { ok: true };
}
