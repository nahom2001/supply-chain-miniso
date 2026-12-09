import { SCM_CONFIG } from '../domain/config';
import {
  DiscrepancyStatus,
  DocumentType,
  FxAllocationState,
  OrderStage,
  Role,
  ShipmentStatus,
  PaymentTerm,
} from '../domain/enums';
import {
  addMonths,
  daysBetween,
  fxAllocationState,
  fxValidUntil,
  shipmentValueUSD,
  uncoveredLines,
  unshippedBalanceUSD,
  proformaTotalUSD,
} from '../domain/derived';
import { allowedTransitions, type Transition } from '../domain/stateMachine';
import { guardFor } from '../domain/guards';
import { canTransition } from '../domain/permissions';
import { scmStore } from '../mock/store';
import { nextShipmentStatuses, SHIPMENT_FLOW } from '../domain/shipmentMachine';
import type {
  ActivityEntry,
  ImportOrder,
  ScmDb,
  Shipment,
} from '../domain/types';

/** Simulated latency: 300-600 ms. No network calls anywhere. */
const delay = (): Promise<void> =>
  new Promise((res) => setTimeout(res, 300 + Math.round(Math.random() * 300)));

export interface ActionResult {
  ok: boolean;
  message: string;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export interface OrderListRow {
  id: string;
  reference: string;
  stage: OrderStage;
  paymentTerm: ImportOrder['paymentTerm'];
  supplierName: string;
  bankName: string;
  totalUSD: number;
  shippedUSD: number;
  unshippedUSD: number;
  shipmentCount: number;
  createdAt: string;
  permitValidUntil?: string;
  fxWindowState?: FxAllocationState;
}

export async function listOrders(): Promise<OrderListRow[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.orders)
    .map((o) => {
      const fx = o.fxAllocationId ? db.fxAllocations[o.fxAllocationId] : undefined;
      const permit = o.permitId ? db.bankPermits[o.permitId] : undefined;
      const supplier = db.suppliers[o.supplierId];
      const bank = db.banks[o.bankId];
      const shippedUSD = o.shipmentIds.reduce((s, sid) => {
        const sh = db.shipments[sid];
        return s + (sh ? shipmentValueUSD(sh) : 0);
      }, 0);
      return {
        id: o.id,
        reference: o.reference,
        stage: o.stage,
        paymentTerm: o.paymentTerm,
        supplierName: supplier?.name ?? '—',
        bankName: bank ? `${bank.name} (${bank.branch})` : '—',
        totalUSD: proformaTotalUSD(o),
        shippedUSD,
        unshippedUSD: proformaTotalUSD(o) - shippedUSD,
        shipmentCount: o.shipmentIds.length,
        createdAt: o.createdAt,
        permitValidUntil: permit?.validUntil,
        fxWindowState: fx?.eswRegistration ? undefined : fxAllocationState(fx, db.demoToday),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getOrder(id: string): Promise<ImportOrder | undefined> {
  await delay();
  return scmStore.getSnapshot().orders[id];
}

export async function getShipment(id: string): Promise<Shipment | undefined> {
  await delay();
  return scmStore.getSnapshot().shipments[id];
}

export async function listShipmentsForOrder(orderId: string): Promise<Shipment[]> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return [];
  return order.shipmentIds.map((sid) => db.shipments[sid]).filter((s): s is Shipment => !!s);
}

export async function listActivity(
  entityType: ActivityEntry['entityType'],
  entityId: string,
): Promise<ActivityEntry[]> {
  await delay();
  return scmStore
    .getSnapshot()
    .activityLog.filter((a) => a.entityType === entityType && a.entityId === entityId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

// ---------------------------------------------------------------------------
// Order actions (state machine)
// ---------------------------------------------------------------------------

export interface AvailableAction {
  transition: Transition;
  guardOk: boolean;
  guardReason?: string;
  roleAllowed: boolean;
}

export async function getOrderActions(orderId: string, role: Role): Promise<AvailableAction[]> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return [];
  return allowedTransitions(order.stage, order.paymentTerm).map((t) => {
    const guard = guardFor(t.guard)(db, order);
    return {
      transition: t,
      guardOk: guard.ok,
      guardReason: guard.reason,
      roleAllowed: canTransition(t.guard, role),
    };
  });
}

export async function performOrderTransition(
  orderId: string,
  toStage: OrderStage,
  role: Role,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  const transition = allowedTransitions(order.stage, order.paymentTerm).find((t) => t.to === toStage);
  if (!transition) return { ok: false, message: `Cannot move from ${order.stage} to ${toStage}.` };

  const guard = guardFor(transition.guard)(db, order);
  if (!guard.ok) return { ok: false, message: guard.reason ?? 'Guard failed.' };
  if (!canTransition(transition.guard, role))
    return { ok: false, message: `Role ${roleLabel} cannot perform this action.` };

  const fromStage = order.stage;
  scmStore.mutate((draft) => {
    const o = draft.orders[orderId];
    if (o) o.stage = toStage;
  });
  scmStore.log({
    entityType: 'order',
    entityId: orderId,
    actorRole: roleLabel,
    action: transition.label,
    from: fromStage,
    to: toStage,
    detail: `Guard ${transition.guard} passed.`,
  });
  return { ok: true, message: `Order moved to ${toStage}.` };
}

// Data-capture services required by the guards --------------------------------

export async function recordManagementApproval(
  orderId: string,
  approval: { approvedBy: string; comment?: string; date?: string },
): Promise<ActionResult> {
  await delay();
  scmStore.mutate((draft) => {
    const o = draft.orders[orderId];
    if (o) {
      o.managementApproval = {
        approvedBy: approval.approvedBy,
        date: approval.date ?? scmStore.getToday(),
        comment: approval.comment,
      };
    }
  });
  return { ok: true, message: 'Management approval recorded.' };
}

export async function createFxRequest(
  orderId: string,
  bankId: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  const fxId = scmStore.nextId('FX');
  scmStore.mutate((draft) => {
    draft.fxAllocations[fxId] = {
      id: fxId,
      orderId,
      bankId,
      requestRef: `${fxId}-REQ`,
      requestDate: scmStore.getToday(),
      margin: { needed: false },
    };
    const o = draft.orders[orderId];
    if (o) {
      o.fxAllocationId = fxId;
      o.bankId = bankId;
      o.stage = OrderStage.FxRequested;
    }
  });
  scmStore.log({
    entityType: 'fx',
    entityId: fxId,
    actorRole: roleLabel,
    action: 'FX request submitted (form, proforma, undertaking letters)',
  });
  return { ok: true, message: 'FX request submitted.' };
}

export async function recordFxApproval(
  orderId: string,
  ref: string,
  date: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.fxAllocationId) return { ok: false, message: 'No FX request on this order.' };
  const fx = db.fxAllocations[order.fxAllocationId];
  const until = new Date(date);
  until.setDate(until.getDate() + SCM_CONFIG.FX_ALLOCATION_DAYS);
  const untilIso = until.toISOString().slice(0, 10);
  if (fx?.approval) return { ok: false, message: 'FX approval already recorded.' };
  scmStore.mutate((draft) => {
    const f = draft.fxAllocations[order.fxAllocationId!];
    if (f) f.approval = { ref, date };
  });
  scmStore.log({
    entityType: 'fx',
    entityId: order.fxAllocationId,
    actorRole: roleLabel,
    action: `FX approval recorded (${ref}) — allocation valid until ${untilIso}`,
  });
  return { ok: true, message: `FX approval recorded. Allocation valid until ${untilIso}.` };
}

export async function registerEsw(orderId: string, ref: string, roleLabel: string): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.fxAllocationId) return { ok: false, message: 'No FX request on this order.' };
  const fx = db.fxAllocations[order.fxAllocationId];
  if (!fx?.approval) return { ok: false, message: 'Record the FX approval first.' };
  const until = fxValidUntil(fx);
  if (until && daysBetween(scmStore.getToday(), until) < 0)
    return { ok: false, message: `FX allocation expired on ${until}.` };
  scmStore.mutate((draft) => {
    const f = draft.fxAllocations[order.fxAllocationId!];
    if (f) {
      f.eswRegistration = {
        ref,
        date: scmStore.getToday(),
        attachedDocs: [DocumentType.FxRequestForm, DocumentType.PackingList],
      };
    }
    const o = draft.orders[orderId];
    if (o) o.stage = OrderStage.FxRegisteredEsw;
  });
  scmStore.log({
    entityType: 'fx',
    entityId: order.fxAllocationId,
    actorRole: roleLabel,
    action: `FX approval registered on ESW (${ref})`,
    to: OrderStage.FxRegisteredEsw,
  });
  return { ok: true, message: 'Registered on ESW.' };
}

// ---------------------------------------------------------------------------
// Shipment advance
// ---------------------------------------------------------------------------

export async function advanceShipment(
  shipmentId: string,
  to: ShipmentStatus,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  const allowed = nextShipmentStatuses(shipment.status);
  if (!allowed.includes(to)) return { ok: false, message: `Cannot move from ${shipment.status} to ${to}.` };

  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (s) s.status = to;
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: 'Status advanced',
    from: shipment.status,
    to,
  });
  return { ok: true, message: `Shipment moved to ${to}.` };
}

export function shipmentFlow(): ShipmentStatus[] {
  return SHIPMENT_FLOW;
}

// ---------------------------------------------------------------------------
// Dashboard KPIs (derived, never stored)
// ---------------------------------------------------------------------------

export interface DashboardKpis {
  filesByStage: { stage: OrderStage; count: number }[];
  fxExpiringSoon: number;
  fxExpired: number;
  permitsNearExpiry: number;
  pendingMgmtApprovals: number;
  shipmentsInTransit: number;
  docSetsAwaitingVerification: number;
  openDiscrepancies: number;
  unshippedBalanceAwaitingDecision: { orderId: string; reference: string; balanceUSD: number }[];
  containerDepositsOutstanding: number;
  taxCposPending: number;
  expectedDeliveries: number;
  depositRefundsPending: number;
  incomingStock: number;
  availableStock: number;
  uncoveredLinesByOrder: { orderId: string; reference: string; uncovered: number }[];
}

function isActive(o: ImportOrder): boolean {
  return o.stage !== OrderStage.Closed && o.stage !== OrderStage.Cancelled;
}

export async function getDashboardKpis(): Promise<DashboardKpis> {
  await delay();
  const db = scmStore.getSnapshot();
  const orders = Object.values(db.orders);
  const shipments = Object.values(db.shipments);

  const stageCounts = new Map<OrderStage, number>();
  orders.forEach((o) => stageCounts.set(o.stage, (stageCounts.get(o.stage) ?? 0) + 1));

  let fxExpiringSoon = 0;
  let fxExpired = 0;
  let permitsNearExpiry = 0;
  let depositsOutstanding = 0;
  let taxPending = 0;
  let refundsPending = 0;

  orders.forEach((o) => {
    const fx = o.fxAllocationId ? db.fxAllocations[o.fxAllocationId] : undefined;
    const state = fxAllocationState(fx, db.demoToday);
    if (state === FxAllocationState.ExpiringSoon) fxExpiringSoon += 1;
    if (state === FxAllocationState.Expired) fxExpired += 1;

    const permit = o.permitId ? db.bankPermits[o.permitId] : undefined;
    if (permit && daysBetween(scmStore.getToday(), permit.validUntil) <= 30) permitsNearExpiry += 1;

    const customs = o.customsId ? db.customs[o.customsId] : undefined;
    if (customs?.deposit && !customs.release?.stampedAgreement) depositsOutstanding += 1;
    if (customs?.tax && !customs.tax.paidDate) taxPending += 1;

    const co = o.closeOutId ? db.closeOuts[o.closeOutId] : undefined;
    if (co && !co.eslInterchange?.printout?.received) refundsPending += 1;
  });

  const stock = Object.values(db.stockItems);
  const inTransitMap = Object.values(db.shipments)
    .filter(s => !['Received (GRN)', 'Finance Close-out', 'Deposit Refund Pending', 'Closed'].includes(s.status))
    .flatMap(s => {
      const order = db.orders[s.orderId];
      return s.lines.map(l => {
        const pl = order?.proforma.lines.find(pl => pl.id === l.proformaLineId);
        return { productId: pl?.productId ?? '', qty: l.qty };
      });
    })
    .reduce((acc, { productId, qty }) => { acc.set(productId, (acc.get(productId) ?? 0) + qty); return acc; }, new Map<string, number>());
  const incomingStock = Array.from(inTransitMap.values()).reduce((s, v) => s + v, 0);
  const availableStock = stock.reduce((s, i) => s + Math.max(0, i.onHand - i.reserved - i.held), 0);

  return {
    filesByStage: [...stageCounts.entries()].map(([stage, count]) => ({ stage, count })),
    fxExpiringSoon,
    fxExpired,
    permitsNearExpiry,
    pendingMgmtApprovals: orders.filter((o) => o.stage === OrderStage.PendingMgmtApproval).length,
    shipmentsInTransit: shipments.filter((s) => s.dates.arrived === undefined).length,
    docSetsAwaitingVerification: shipments.filter((s) => s.status === ShipmentStatus.VerificationPending).length,
    openDiscrepancies: shipments.reduce(
      (s, sh) => s + sh.discrepancies.filter((d) => d.status === DiscrepancyStatus.Open).length,
      0,
    ),
    unshippedBalanceAwaitingDecision: orders
      .filter((o) => o.shipmentIds.length > 0 && unshippedBalanceUSD(db, o) > 0 && o.stage === OrderStage.PartiallyShipped)
      .map((o) => ({ orderId: o.id, reference: o.reference, balanceUSD: unshippedBalanceUSD(db, o) })),
    containerDepositsOutstanding: depositsOutstanding,
    taxCposPending: taxPending,
    expectedDeliveries: shipments.filter((s) => s.dates.etaPort && daysBetween(scmStore.getToday(), s.dates.etaPort) >= 0).length,
    depositRefundsPending: refundsPending,
    incomingStock,
    availableStock,
    uncoveredLinesByOrder: orders
      .filter((o) => o.permitId && isActive(o))
      .map((o) => ({ orderId: o.id, reference: o.reference, uncovered: uncoveredLines(db, o).length }))
      .filter((r) => r.uncovered > 0),
  };
}

// ---------------------------------------------------------------------------
// Demo data
// ---------------------------------------------------------------------------

export async function resetDemoData(): Promise<ActionResult> {
  await delay();
  scmStore.reset();
  return { ok: true, message: 'Demo data reset.' };
}

/** Exposed for the debug view. */
export function rawDb(): ScmDb {
  return scmStore.getSnapshot();
}

// ---------------------------------------------------------------------------
// Phase 3-A services
// ---------------------------------------------------------------------------

// Phase 3-A services — type imports only (all runtime imports are at the top)
import type {
  FxAllocation,
  InsurancePolicy,
  BankPermit,
  LetterOfCredit,
  Proforma,
  ProformaLine,
} from '../domain/types';

// ── Create / edit order ─────────────────────────────────────────────────────

export interface CreateOrderInput {
  supplierId: string;
  bankId: string;
  paymentTerm: PaymentTerm;
  proforma: Omit<Proforma, 'lines'> & { lines: Omit<ProformaLine, 'id'>[] };
}

export async function createOrder(input: CreateOrderInput, roleLabel: string): Promise<ActionResult & { id?: string }> {
  await delay();
  const totalUSD = input.proforma.lines.reduce((s, l) => s + l.qty * l.unitPriceUSD, 0);
  if (input.paymentTerm === PaymentTerm.TT && totalUSD > SCM_CONFIG.TT_CAP_USD)
    return { ok: false, message: `TT advance payment cannot exceed USD ${SCM_CONFIG.TT_CAP_USD.toLocaleString()}. Proforma total: USD ${totalUSD.toLocaleString()}.` };
  const id = scmStore.nextId('O');
  const lines: ProformaLine[] = input.proforma.lines.map((l, i) => ({
    ...l,
    id: `${id}-L${i + 1}`,
    lineNo: i + 1,
  }));
  scmStore.mutate((draft) => {
    draft.orders[id] = {
      id,
      reference: input.proforma.proformaNo,
      stage: OrderStage.Draft,
      paymentTerm: input.paymentTerm,
      supplierId: input.supplierId,
      bankId: input.bankId,
      proforma: { ...input.proforma, lines },
      shipmentIds: [],
      createdAt: scmStore.getToday(),
    };
  });
  scmStore.log({ entityType: 'order', entityId: id, actorRole: roleLabel, action: 'Import order created', to: OrderStage.Draft });
  return { ok: true, message: 'Order created.', id };
}

export async function updateProformaLines(
  orderId: string,
  lines: Omit<ProformaLine, 'id'>[],
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  if (order.stage !== OrderStage.Draft) return { ok: false, message: 'Proforma lines can only be edited in Draft stage.' };
  const newLines: ProformaLine[] = lines.map((l, i) => ({ ...l, id: `${orderId}-L${i + 1}`, lineNo: i + 1 }));
  scmStore.mutate((draft) => {
    const o = draft.orders[orderId];
    if (o) o.proforma.lines = newLines;
  });
  scmStore.log({ entityType: 'order', entityId: orderId, actorRole: roleLabel, action: 'Proforma lines updated' });
  return { ok: true, message: 'Lines saved.' };
}

export async function rejectProforma(orderId: string, reason: string, roleLabel: string): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  if (order.stage !== OrderStage.PendingMgmtApproval) return { ok: false, message: 'Only pending-approval orders can be rejected.' };
  scmStore.mutate((draft) => {
    const o = draft.orders[orderId];
    if (o) o.stage = OrderStage.Draft;
  });
  scmStore.log({ entityType: 'order', entityId: orderId, actorRole: roleLabel, action: `Proforma rejected: ${reason}`, from: OrderStage.PendingMgmtApproval, to: OrderStage.Draft });
  return { ok: true, message: 'Proforma returned to Draft.' };
}

// ── Bank & FX ────────────────────────────────────────────────────────────────

export async function updateMarginRequest(
  orderId: string,
  margin: { needed: boolean; letterRef?: string; supplierName?: string; invoiceValueUSD?: number; status?: 'requested' | 'approved' | 'rejected' },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.fxAllocationId) return { ok: false, message: 'No FX request on this order.' };
  scmStore.mutate((draft) => {
    const fx = draft.fxAllocations[order.fxAllocationId!];
    if (fx) fx.margin = margin as FxAllocation['margin'];
  });
  scmStore.log({ entityType: 'fx', entityId: order.fxAllocationId, actorRole: roleLabel, action: `Margin request ${margin.needed ? 'recorded' : 'not needed'} — ${margin.status ?? 'pending'}` });
  return { ok: true, message: 'Margin request saved.' };
}

export async function recordFxCancellation(
  orderId: string,
  data: { reason: string; supplierConfirmationRef: string; creditedBackETB?: number; returnedToAccount?: boolean },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.fxAllocationId) return { ok: false, message: 'No FX allocation on this order.' };
  scmStore.mutate((draft) => {
    const fx = draft.fxAllocations[order.fxAllocationId!];
    if (fx) fx.cancellation = { requested: true, ...data };
  });
  scmStore.log({ entityType: 'fx', entityId: order.fxAllocationId, actorRole: roleLabel, action: `Balance cancellation requested — ${data.reason}` });
  return { ok: true, message: 'Cancellation request recorded.' };
}

// ── Insurance ─────────────────────────────────────────────────────────────────

export interface InsuranceRequestInput {
  orderId: string;
  insurerId: string;
  requestRef: string;
  coveredLineIds: string[];
  rateETBPerUSD: number;
  etbEquivalent: number;
  contingencyPct: number;
}

export async function createInsuranceRequest(input: InsuranceRequestInput, roleLabel: string): Promise<ActionResult & { id?: string }> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[input.orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  const id = scmStore.nextId('INS');
  scmStore.mutate((draft) => {
    draft.insurancePolicies[id] = {
      id, orderId: input.orderId, insurerId: input.insurerId,
      requestRef: input.requestRef, requestDate: scmStore.getToday(),
      policyNo: '', policyDate: scmStore.getToday(),
      coveredLineIds: input.coveredLineIds,
      rateETBPerUSD: input.rateETBPerUSD,
      etbEquivalent: input.etbEquivalent,
      contingencyPct: input.contingencyPct,
      premiumETB: 0,
      partialShipmentLetters: [],
    };
    const o = draft.orders[input.orderId];
    if (o) {
      o.insurancePolicyId = id;
      o.stage = OrderStage.InsuranceRequested;
    }
  });
  scmStore.log({ entityType: 'insurance', entityId: id, actorRole: roleLabel, action: `Insurance request submitted (${input.requestRef})`, to: OrderStage.InsuranceRequested });
  return { ok: true, message: 'Insurance request submitted.', id };
}

export async function recordInsuranceApproval(
  orderId: string,
  data: { policyNo: string; policyDate: string; premiumETB: number; receiptNo?: string; billNo?: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.insurancePolicyId) return { ok: false, message: 'No insurance request on this order.' };
  scmStore.mutate((draft) => {
    const ins = draft.insurancePolicies[order.insurancePolicyId!];
    if (ins) {
      ins.policyNo = data.policyNo;
      ins.policyDate = data.policyDate;
      ins.premiumETB = data.premiumETB;
      if (data.receiptNo) ins.premiumReceipt = { no: data.receiptNo, paidDate: data.policyDate, billNo: data.billNo };
    }
    const o = draft.orders[orderId];
    if (o) o.stage = OrderStage.InsuranceApproved;
  });
  scmStore.log({ entityType: 'insurance', entityId: order.insurancePolicyId, actorRole: roleLabel, action: `Insurance approved: policy ${data.policyNo}`, to: OrderStage.InsuranceApproved });
  return { ok: true, message: 'Insurance approval recorded.' };
}

export async function requestPartialShipmentLetter(
  orderId: string,
  shipmentId: string,
  commercialInvoiceRef: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.insurancePolicyId) return { ok: false, message: 'No insurance policy on this order.' };
  scmStore.mutate((draft) => {
    const ins = draft.insurancePolicies[order.insurancePolicyId!];
    if (ins) {
      const existing = ins.partialShipmentLetters.find((l) => l.shipmentId === shipmentId);
      if (!existing) {
        ins.partialShipmentLetters.push({ shipmentId, requestDate: scmStore.getToday(), policyNo: ins.policyNo, commercialInvoiceRef });
      }
    }
  });
  scmStore.log({ entityType: 'insurance', entityId: order.insurancePolicyId, actorRole: roleLabel, action: `Partial shipment letter requested for shipment ${shipmentId} (CI: ${commercialInvoiceRef})` });
  return { ok: true, message: 'Partial shipment letter requested.' };
}

// ── Bank permit ───────────────────────────────────────────────────────────────

export interface PermitRequestInput {
  orderId: string;
  coveredLineIds: string[];
  fcyUSD: number;
  etbEquivalentHeader: number;
}

export async function createPermitRequest(input: PermitRequestInput, roleLabel: string): Promise<ActionResult & { id?: string }> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[input.orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  // Check dual gate
  const fx = order.fxAllocationId ? db.fxAllocations[order.fxAllocationId] : undefined;
  if (!fx?.approval) return { ok: false, message: 'FX must be approved before the permit request.' };
  if (!fx.eswRegistration) return { ok: false, message: 'FX must be registered on ESW before the permit request.' };
  const ins = order.insurancePolicyId ? db.insurancePolicies[order.insurancePolicyId] : undefined;
  if (!ins?.policyNo) return { ok: false, message: 'Approved insurance must be attached before the permit request.' };
  const id = scmStore.nextId('PER');
  scmStore.mutate((draft) => {
    draft.bankPermits[id] = {
      id, orderId: input.orderId,
      permitNo: '', appNo: `APP-${id}`, approvalNo: '',
      authorizedDate: scmStore.getToday(), validUntil: scmStore.getToday(),
      paymentMethod: order.paymentTerm as unknown as PaymentTerm,
      coveredLineIds: input.coveredLineIds,
      amounts: { fcyUSD: input.fcyUSD, etbEquivalentHeader: input.etbEquivalentHeader, etbLineTotal: input.etbEquivalentHeader, freightUSD: 0, insuranceUSD: 0 },
    };
    const o = draft.orders[input.orderId];
    if (o) { o.permitId = id; o.stage = OrderStage.PermitRequested; }
  });
  scmStore.log({ entityType: 'permit', entityId: id, actorRole: roleLabel, action: `Bank permit request submitted (USD ${input.fcyUSD})`, to: OrderStage.PermitRequested });
  return { ok: true, message: 'Permit request submitted.', id };
}

export async function recordPermitApproval(
  orderId: string,
  data: { permitNo: string; approvalNo: string; appNo: string; authorizedDate: string; validUntil: string; poRef?: { no: string; date: string; validUntil?: string } },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.permitId) return { ok: false, message: 'No permit request on this order.' };
  scmStore.mutate((draft) => {
    const p = draft.bankPermits[order.permitId!];
    if (p) { Object.assign(p, data); }
    const o = draft.orders[orderId];
    if (o) o.stage = OrderStage.PermitApproved;
  });
  scmStore.log({ entityType: 'permit', entityId: order.permitId, actorRole: roleLabel, action: `Permit approved: ${data.permitNo}`, to: OrderStage.PermitApproved });
  return { ok: true, message: 'Permit approval recorded.' };
}

// ── LC cycle ─────────────────────────────────────────────────────────────────

export async function createLc(orderId: string, draftRef: string, roleLabel: string): Promise<ActionResult & { id?: string }> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  if (order.paymentTerm !== PaymentTerm.LC) return { ok: false, message: 'LC cycle is for LC orders only.' };
  const id = scmStore.nextId('LC');
  const issuedDate = scmStore.getToday();
  const dueDate = addMonths(issuedDate, SCM_CONFIG.LC_VALIDITY_MONTHS);
  scmStore.mutate((draft) => {
    draft.lettersOfCredit[id] = {
      id, orderId, draftRef, draftDate: scmStore.getToday(),
      validityMonths: SCM_CONFIG.LC_VALIDITY_MONTHS,
      issuedDate,
      followUpLog: [{ dueDate, checked: false }],
    };
    const o = draft.orders[orderId];
    if (o) { o.lcId = id; o.stage = OrderStage.LcDraftWithBeneficiary; }
  });
  scmStore.log({ entityType: 'permit', entityId: id, actorRole: roleLabel, action: `Draft LC requested from bank (${draftRef})`, to: OrderStage.LcDraftWithBeneficiary });
  return { ok: true, message: 'Draft LC recorded.', id };
}

export async function recordLcBeneficiaryFeedback(
  orderId: string,
  comments: string[],
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.lcId) return { ok: false, message: 'No LC on this order.' };
  scmStore.mutate((draft) => {
    const lc = draft.lettersOfCredit[order.lcId!];
    if (lc) { lc.beneficiaryReview = { received: true, comments }; }
    const o = draft.orders[orderId];
    if (o && comments.length > 0) o.stage = OrderStage.LcCorrections;
  });
  scmStore.log({ entityType: 'permit', entityId: order.lcId, actorRole: roleLabel, action: `Beneficiary feedback recorded: ${comments.length} correction(s)` });
  return { ok: true, message: 'Beneficiary feedback saved.' };
}

export async function sendLcCorrections(orderId: string, roleLabel: string): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.lcId) return { ok: false, message: 'No LC on this order.' };
  scmStore.mutate((draft) => {
    const lc = draft.lettersOfCredit[order.lcId!];
    if (lc) lc.corrections = { madeOnCopy: true, sentDate: draft.demoToday };
  });
  scmStore.log({ entityType: 'permit', entityId: order.lcId, actorRole: roleLabel, action: 'LC corrections sent to bank (made on copy, via Liaison)' });
  return { ok: true, message: 'Corrections sent.' };
}

export async function recordFinalLc(
  orderId: string,
  data: { finalRef: string; finalDate: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.lcId) return { ok: false, message: 'No LC on this order.' };
  const lc = db.lettersOfCredit[order.lcId];
  if (!lc?.corrections?.sentDate) return { ok: false, message: 'Send LC corrections first.' };
  const daysWaited = Math.round((new Date(scmStore.getToday()).getTime() - new Date(lc.corrections.sentDate).getTime()) / 86400000);
  if (daysWaited < 1) return { ok: false, message: 'Ask the bank for the final LC one day later (SOP §1.11).' };
  scmStore.mutate((draft) => {
    const l = draft.lettersOfCredit[order.lcId!];
    if (l) { l.finalRef = data.finalRef; l.finalDate = data.finalDate; }
    const o = draft.orders[orderId];
    if (o) o.stage = OrderStage.FinalLcIssued;
  });
  scmStore.log({ entityType: 'permit', entityId: order.lcId, actorRole: roleLabel, action: `Final LC issued: ${data.finalRef}`, to: OrderStage.FinalLcIssued });
  return { ok: true, message: 'Final LC recorded.' };
}

export async function sendFinalLcToBeneficiary(
  orderId: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.lcId) return { ok: false, message: 'No LC on this order.' };
  const lc = db.lettersOfCredit[order.lcId];
  if (!lc?.finalRef) return { ok: false, message: 'Record the final LC first.' };
  scmStore.mutate((draft) => {
    const l = draft.lettersOfCredit[order.lcId!];
    if (l) { l.sentToBeneficiaryDate = draft.demoToday; l.originalReceiptConfirmed = false; }
    const o = draft.orders[orderId];
    if (o) o.stage = OrderStage.LcSent;
  });
  scmStore.log({ entityType: 'permit', entityId: order.lcId, actorRole: roleLabel, action: 'Final LC sent to beneficiary', to: OrderStage.LcSent });
  return { ok: true, message: 'LC sent.' };
}

export async function confirmLcOriginalReceived(orderId: string, roleLabel: string): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.lcId) return { ok: false, message: 'No LC on this order.' };
  scmStore.mutate((draft) => {
    const l = draft.lettersOfCredit[order.lcId!];
    if (l) l.originalReceiptConfirmed = true;
  });
  scmStore.log({ entityType: 'permit', entityId: order.lcId, actorRole: roleLabel, action: 'Beneficiary confirmed receipt of original LC (SOP §1.12)' });
  return { ok: true, message: 'Original LC receipt confirmed.' };
}

export async function checkLcValidity(orderId: string, checkedBy: string, roleLabel: string): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.lcId) return { ok: false, message: 'No LC on this order.' };
  const lc = db.lettersOfCredit[order.lcId];
  const nextDue = addMonths(scmStore.getToday(), 0); // same date — mark today's log entry
  scmStore.mutate((draft) => {
    const l = draft.lettersOfCredit[order.lcId!];
    if (!l) return;
    // mark current pending entry checked, add next follow-up 15 days out
    const pending = l.followUpLog.find((e) => !e.checked);
    if (pending) pending.checked = true;
    // compute next due from last entry
    const last = l.followUpLog[l.followUpLog.length - 1];
    const nxtDate = new Date(last?.dueDate ?? scmStore.getToday());
    nxtDate.setDate(nxtDate.getDate() + SCM_CONFIG.VALIDITY_FOLLOWUP_DAYS);
    l.followUpLog.push({ dueDate: nxtDate.toISOString().slice(0, 10), checked: false });
    void nextDue; void lc;
  });
  scmStore.log({ entityType: 'permit', entityId: order.lcId, actorRole: roleLabel, action: `15-day LC/CAD validity follow-up completed by ${checkedBy}` });
  return { ok: true, message: 'Follow-up checked. Next due in 15 days.' };
}

// ── Queue helpers ─────────────────────────────────────────────────────────────

export async function listFxQueue(): Promise<ImportOrder[]> {
  await delay();
  const db = scmStore.getSnapshot();
  const FX_STAGES = [OrderStage.FxRequested, OrderStage.MarginRequested, OrderStage.FxApproved, OrderStage.FxRegisteredEsw, OrderStage.InsuranceRequested, OrderStage.InsuranceApproved];
  return Object.values(db.orders).filter((o) => FX_STAGES.includes(o.stage));
}

export async function listInsuranceQueue(): Promise<ImportOrder[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.orders).filter((o) =>
    o.stage === OrderStage.InsuranceRequested || o.stage === OrderStage.InsuranceApproved,
  );
}

export async function listPermitsQueue(): Promise<ImportOrder[]> {
  await delay();
  const db = scmStore.getSnapshot();
  const PERMIT_STAGES: OrderStage[] = [
    OrderStage.PermitRequested, OrderStage.PermitApproved,
    OrderStage.LcDraftWithBeneficiary, OrderStage.LcCorrections, OrderStage.FinalLcIssued, OrderStage.LcSent,
  ];
  return Object.values(db.orders).filter((o) => PERMIT_STAGES.includes(o.stage));
}

export async function getFxAllocation(id: string): Promise<FxAllocation | undefined> {
  await delay();
  return scmStore.getSnapshot().fxAllocations[id];
}

export async function getInsurancePolicy(id: string): Promise<InsurancePolicy | undefined> {
  await delay();
  return scmStore.getSnapshot().insurancePolicies[id];
}

export async function getBankPermit(id: string): Promise<BankPermit | undefined> {
  await delay();
  return scmStore.getSnapshot().bankPermits[id];
}

export async function getLetterOfCredit(id: string): Promise<LetterOfCredit | undefined> {
  await delay();
  return scmStore.getSnapshot().lettersOfCredit[id];
}

export type { FxAllocation, InsurancePolicy, BankPermit, LetterOfCredit, Proforma, ProformaLine };

// ---------------------------------------------------------------------------
// Phase 3-B services
// ---------------------------------------------------------------------------

import type { ShipmentLine, Container, DocumentRecord, DocumentValues } from '../domain/types';
import { ContainerType, DiscrepancySeverity, DocumentState } from '../domain/enums';

// ── Shipment CRUD ────────────────────────────────────────────────────────────

export async function createShipment(
  orderId: string,
  input: {
    invoiceNo: string;
    lines: { proformaLineId: string; qty: number; unitPriceUSD: number }[];
    containers: { type: ContainerType; containerNo: string; sealNo?: string; cartons: number; netKg: number; grossKg: number; cbm: number }[];
    dates: { loaded?: string; etaPort?: string };
    skipFreightReason?: string;
  },
  roleLabel: string,
): Promise<ActionResult & { id?: string }> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };
  const id = scmStore.nextId('SH');
  const lines: ShipmentLine[] = input.lines.map((l, i) => ({
    id: `${id}-L${i + 1}`,
    proformaLineId: l.proformaLineId,
    qty: l.qty,
    unitPriceUSD: l.unitPriceUSD,
  }));
  const containers: Container[] = input.containers.map((c, i) => ({
    id: `${id}-C${i + 1}`,
    type: c.type,
    containerNo: c.containerNo,
    sealNo: c.sealNo,
    cartons: c.cartons,
    netKg: c.netKg,
    grossKg: c.grossKg,
    cbm: c.cbm,
  }));
  scmStore.mutate((draft) => {
    draft.shipments[id] = {
      id,
      orderId,
      invoiceNo: input.invoiceNo,
      asPerProformaNo: order.proforma.proformaNo,
      status: ShipmentStatus.AwaitingDraftDocs,
      lines,
      containers,
      docs: [],
      discrepancies: [],
      settlement: { decided: false, settled: false },
      dates: input.dates,
      skipFreightReason: input.skipFreightReason,
    };
    const o = draft.orders[orderId];
    if (o) {
      o.shipmentIds.push(id);
      if (o.stage === OrderStage.AwaitingShipment) {
        o.stage = OrderStage.PartiallyShipped;
      }
    }
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: id,
    actorRole: roleLabel,
    action: `Shipment created: invoice ${input.invoiceNo}`,
    to: ShipmentStatus.AwaitingDraftDocs,
  });
  return { ok: true, message: 'Shipment created.', id };
}

export async function updateShipmentDhl(
  shipmentId: string,
  dhlNo: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (!s) return;
    s.dhlTrackingNo = dhlNo;
    if (s.status === ShipmentStatus.DocsFinalized) {
      s.status = ShipmentStatus.OriginalsInTransit;
    }
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: `DHL tracking number recorded: ${dhlNo}`,
    from: shipment.status === ShipmentStatus.DocsFinalized ? ShipmentStatus.DocsFinalized : undefined,
    to: shipment.status === ShipmentStatus.DocsFinalized ? ShipmentStatus.OriginalsInTransit : undefined,
  });
  return { ok: true, message: 'DHL tracking number saved.' };
}

export async function confirmOriginalsAtBank(
  shipmentId: string,
  date: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (!s) return;
    s.originalsAtBank = { confirmed: true, date };
    s.status = ShipmentStatus.OriginalsAtBank;
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: `Original documents confirmed at bank on ${date}`,
    from: shipment.status,
    to: ShipmentStatus.OriginalsAtBank,
  });
  return { ok: true, message: 'Originals confirmed at bank.' };
}

export async function addDocumentToShipment(
  shipmentId: string,
  doc: { type: DocumentType; refNo: string; date: string; state: DocumentState; fileChip: { name: string; sizeKb: number }; values?: DocumentValues },
  roleLabel: string,
): Promise<ActionResult & { id?: string }> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  const docId = scmStore.nextId('DOC');
  const newDoc: DocumentRecord = {
    id: docId,
    shipmentId,
    type: doc.type,
    refNo: doc.refNo,
    date: doc.date,
    state: doc.state,
    fileChip: doc.fileChip,
    values: doc.values,
  };
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (s) s.docs.push(newDoc);
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: `Document added: ${doc.type} (${doc.refNo})`,
  });
  return { ok: true, message: 'Document added.', id: docId };
}

export async function recordSettlementDecision(
  shipmentId: string,
  settle: boolean,
  decidedBy: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (!s) return;
    s.settlement.decided = true;
    s.settlement.decidedBy = decidedBy;
    s.settlement.settled = settle;
    if (settle) {
      s.status = ShipmentStatus.Settled;
    }
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: `Settlement decision recorded by ${decidedBy}: ${settle ? 'Settled' : 'Not settled'}`,
    to: settle ? ShipmentStatus.Settled : undefined,
  });
  return { ok: true, message: 'Settlement decision recorded.' };
}

// ── Verification ──────────────────────────────────────────────────────────────

import { runVerification, type VerificationMatrix } from '../domain/verification';

export { runVerification };
export type { VerificationMatrix };

export async function getVerificationMatrix(
  orderId: string,
  shipmentId: string,
): Promise<VerificationMatrix | null> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  const shipment = db.shipments[shipmentId];
  if (!order || !shipment) return null;
  const permit = order.permitId ? db.bankPermits[order.permitId] : undefined;
  return runVerification(order, shipment, permit);
}

export async function approveVerification(
  orderId: string,
  shipmentId: string,
  approvedBy: string,
  overrideReason: string | undefined,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  const permit = db.orders[orderId]?.permitId ? db.bankPermits[db.orders[orderId].permitId!] : undefined;
  const matrix = runVerification(db.orders[orderId]!, shipment, permit);
  if (matrix.hasOpenFails && !overrideReason)
    return { ok: false, message: 'Approval is blocked while Fail items are open. Record a reason to override [Proposed].' };
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.VerificationApproved;
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: `Document verification approved by ${approvedBy}${overrideReason ? ` with override: ${overrideReason}` : ''}`,
    from: ShipmentStatus.VerificationPending,
    to: ShipmentStatus.VerificationApproved,
  });
  return { ok: true, message: 'Verification approved.' };
}

export async function requestRevision(
  shipmentId: string,
  reason: string,
  items: string[],
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  const revId = scmStore.nextId('REV');
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (!s) return;
    s.status = ShipmentStatus.RevisionRequested;
    const existing = s.discrepancies.find(
      (d) => d.code === 'REVISION_REQUESTED' && d.status === DiscrepancyStatus.Open,
    );
    if (!existing) {
      s.discrepancies.push({
        id: revId,
        shipmentId,
        code: 'REVISION_REQUESTED',
        field: 'Multiple fields',
        expected: '—',
        actual: '—',
        severity: DiscrepancySeverity.Fail,
        status: DiscrepancyStatus.RevisionRequested,
        reason,
        revisionRequest: { date: draft.demoToday, items, supplierResponse: undefined },
      });
    } else {
      existing.revisionRequest = { date: draft.demoToday, items };
      existing.status = DiscrepancyStatus.RevisionRequested;
    }
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: `Revision requested from supplier: ${reason}`,
    from: ShipmentStatus.VerificationPending,
    to: ShipmentStatus.RevisionRequested,
  });
  return { ok: true, message: 'Revision request recorded.' };
}

export async function markRevisionResolved(
  shipmentId: string,
  discrepancyId: string,
  resolution: 'resolved' | 'accepted_with_reason',
  reason: string | undefined,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (!s) return;
    const d = s.discrepancies.find((d) => d.id === discrepancyId);
    if (d) {
      d.status =
        resolution === 'resolved' ? DiscrepancyStatus.Resolved : DiscrepancyStatus.AcceptedWithReason;
      if (reason) d.reason = reason;
    }
    const allClosed = s.discrepancies.every(
      (d) =>
        d.status === DiscrepancyStatus.Resolved ||
        d.status === DiscrepancyStatus.AcceptedWithReason,
    );
    if (allClosed && s.status === ShipmentStatus.RevisionRequested) {
      s.status = ShipmentStatus.VerificationPending;
    }
  });
  scmStore.log({
    entityType: 'shipment',
    entityId: shipmentId,
    actorRole: roleLabel,
    action: `Discrepancy ${discrepancyId} marked ${resolution}`,
  });
  return { ok: true, message: 'Discrepancy resolved.' };
}

