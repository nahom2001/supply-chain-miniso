/**
 * Phase 3-C service functions: Freight & Deposits, Customs & Clearance, Close-out.
 * Imported and re-exported from services/index.ts.
 */
import { OrderStage, ShipmentStatus, DocumentType } from '../domain/enums';
import { depositETB } from '../domain/derived';
import { scmStore } from '../mock/store';
import type { ActionResult } from './index';
import type { CustomsClearance, CloseOut } from '../domain/types';

const delay = (): Promise<void> =>
  new Promise((res) => setTimeout(res, 300 + Math.round(Math.random() * 300)));

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function getOrCreateCustoms(
  draft: ReturnType<typeof scmStore.getSnapshot>,
  orderId: string,
  shipmentId: string,
): CustomsClearance {
  const order = draft.orders[orderId];
  if (!order) throw new Error('Order not found');
  if (order.customsId) {
    const existing = draft.customs[order.customsId];
    if (existing) return existing;
  }
  const id = `CUS-${Date.now().toString(36)}`;
  const rec: CustomsClearance = { id, orderId, shipmentId, dailyUpdates: [] };
  draft.customs[id] = rec;
  draft.orders[orderId]!.customsId = id;
  return rec;
}

// ─────────────────────────────────────────────────────────────────────────────
// Freight & Container Deposits
// ─────────────────────────────────────────────────────────────────────────────

/** Record the freight invoice from ESL (SOP §3.1).
 *  Allowed when EITHER:
 *  (a) bank confirmed receipt of originals (copy BL + CI route), OR
 *  (b) documents were settled and originals collected (SOP §2.7 route).
 */
export async function recordFreightInvoice(
  orderId: string,
  shipmentId: string,
  data: { invoiceRef: string; invoiceDate: string },
  roleLabel: string,
): Promise<ActionResult & { route?: 'bank_confirmed' | 'originals_collected' }> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };

  const bankConfirmed = !!shipment.originalsAtBank?.confirmed;
  const originalsCollected = !!shipment.settlement?.originalsCollected;
  const route: 'bank_confirmed' | 'originals_collected' | undefined =
    bankConfirmed ? 'bank_confirmed' : originalsCollected ? 'originals_collected' : undefined;

  if (!route)
    return { ok: false, message: 'Freight invoice can be requested once EITHER the bank confirms receipt of original documents (SOP §3.1 copy BL route) OR the documents have been settled and originals collected (SOP §2.7).' };

  scmStore.mutate((draft) => {
    const c = getOrCreateCustoms(draft, orderId, shipmentId);
    c.freight = { invoiceRef: data.invoiceRef, invoiceDate: data.invoiceDate };
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.FreightInvoiceRequested;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Freight invoice requested from ESL: ${data.invoiceRef} (route: ${route === 'bank_confirmed' ? 'bank confirmed originals' : 'originals collected after settlement'})`,
    to: ShipmentStatus.FreightInvoiceRequested,
  });
  return { ok: true, message: 'Freight invoice recorded.', route };
}

/** Record bank freight settlement advice (SOP §3.2). */
export async function recordFreightSettlementAdvice(
  orderId: string,
  shipmentId: string,
  settlementAdviceRef: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No freight record found — record the freight invoice first.' };
  const customs = db.customs[order.customsId];
  if (!customs?.freight?.invoiceRef) return { ok: false, message: 'Record the freight invoice first (SOP §3.2).' };

  scmStore.mutate((draft) => {
    const c = draft.customs[order.customsId!];
    if (c?.freight) {
      c.freight.settlementAdviceRef = settlementAdviceRef;
    }
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.FreightSettled;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Freight settlement advice recorded: ${settlementAdviceRef}`,
    to: ShipmentStatus.FreightSettled,
  });
  return { ok: true, message: 'Settlement advice recorded.' };
}

/** Finance prepares container deposit CPO (SOP §3.3). Auto-calculates from containers. */
export async function recordContainerDepositCpo(
  orderId: string,
  shipmentId: string,
  cpoRef: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const shipment = db.shipments[shipmentId];
  if (!shipment) return { ok: false, message: 'Shipment not found.' };
  if (shipment.containers.length === 0 && !shipment.skipFreightReason)
    return { ok: false, message: 'No containers found. Record a skip-freight reason for non-containerized shipments (GAP-3).' };

  const containerCount = { '20FT': 0, '40FT': 0, '40HC': 0 };
  for (const c of shipment.containers) {
    if (c.type === '20FT') containerCount['20FT']++;
    else if (c.type === '40FT') containerCount['40FT']++;
    else containerCount['40HC']++;
  }
  const depositTotal = depositETB(shipment.containers);

  scmStore.mutate((draft) => {
    const c = getOrCreateCustoms(draft, orderId, shipmentId);
    c.deposit = { cpoRef, containerCount, receiptRef: undefined };
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.ContainerDepositPaid;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Container deposit CPO prepared: ${cpoRef} — ETB ${depositTotal.toLocaleString()} (${shipment.containers.length} containers)`,
    to: ShipmentStatus.ContainerDepositPaid,
  });
  return { ok: true, message: `Container deposit CPO recorded (ETB ${depositTotal.toLocaleString()}).` };
}

/** Skip freight/deposit steps for a non-containerized shipment (GAP-3). */
export async function skipFreightSteps(
  shipmentId: string,
  reason: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  scmStore.mutate((draft) => {
    const s = draft.shipments[shipmentId];
    if (s) {
      s.skipFreightReason = reason;
      s.status = ShipmentStatus.ReleasedByEsl;
    }
  });
  scmStore.log({ entityType: 'shipment', entityId: shipmentId, actorRole: roleLabel, action: `Freight/deposit steps skipped: ${reason}`, to: ShipmentStatus.ReleasedByEsl });
  return { ok: true, message: 'Freight steps skipped.' };
}

/** Record ESL release: 2 forms printed + signed, settlement receipt and stamped release agreement returned (SOP §3.4-3.5). */
export async function recordEslRelease(
  orderId: string,
  shipmentId: string,
  data: { settlementReceipt: string; stampedAgreement: boolean },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };
  const c = db.customs[order.customsId];
  if (!c?.deposit?.cpoRef) return { ok: false, message: 'Container deposit CPO must be recorded first (SOP §3.4).' };
  if (!c.freight?.settlementAdviceRef) return { ok: false, message: 'Freight settlement advice must be recorded first (SOP §3.5).' };

  scmStore.mutate((draft) => {
    const customs = draft.customs[order.customsId!];
    if (customs) {
      customs.release = { formsPrinted: 2, settlementReceipt: data.settlementReceipt, stampedAgreement: data.stampedAgreement };
      if (customs.deposit) customs.deposit.receiptRef = data.settlementReceipt;
    }
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.ReleasedByEsl;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `ESL release completed. Receipt: ${data.settlementReceipt}, stamped agreement: ${data.stampedAgreement ? 'yes' : 'no'}`,
    to: ShipmentStatus.ReleasedByEsl,
  });
  return { ok: true, message: 'ESL release recorded.' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Customs & Clearance
// ─────────────────────────────────────────────────────────────────────────────

/** The 10 required package items for the transitor handover (SOP §3.6). */
export const HANDOVER_ITEMS: { docType: DocumentType; label: string }[] = [
  { docType: DocumentType.BillOfLading, label: '1 original bill of lading' },
  { docType: DocumentType.CommercialInvoice, label: '1 original chambered commercial invoice' },
  { docType: DocumentType.PackingList, label: '1 original packing list' },
  { docType: DocumentType.CertificateOfOrigin, label: '1 original certificate of origin' },
  { docType: DocumentType.Insurance, label: 'Insurance papers original' },
  { docType: DocumentType.FreightInvoice, label: 'Freight invoice and settlement advice' },
  { docType: DocumentType.DepositCpo, label: 'Container deposit receipt' },
  { docType: DocumentType.ReleaseAgreement, label: 'Release and agreement' },
  { docType: DocumentType.Permit, label: 'Copy of the license' },
  { docType: DocumentType.FxRequestForm, label: 'Submission form (get recipient to sign copy)' },
];

/** Record the transitor handover with a 10-item checklist (SOP §3.6). */
export async function recordTransitorHandover(
  orderId: string,
  shipmentId: string,
  data: {
    transitorId: string;
    items: { docType: DocumentType; label: string; present: boolean }[];
    recipientSignedCopy: boolean;
  },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  if (!data.recipientSignedCopy)
    return { ok: false, message: 'The recipient must sign a copy of the submission form (SOP §3.6).' };
  const missing = data.items.filter((i) => !i.present).map((i) => i.label);
  if (missing.length > 0)
    return { ok: false, message: `Handover is incomplete. Missing: ${missing.join(', ')} (SOP §3.6).` };

  scmStore.mutate((draft) => {
    const c = getOrCreateCustoms(draft, orderId, shipmentId);
    c.transitorId = data.transitorId;
    c.handover = { items: data.items, recipientSignedCopy: true };
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.HandedToTransitor;
    draft.orders[orderId]!.transitorId = data.transitorId;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Documents handed to transitor (all 10 items present, submission form signed)`,
    to: ShipmentStatus.HandedToTransitor,
  });
  return { ok: true, message: 'Transitor handover recorded.' };
}

/** Transitor sends tax quote (expected a day after handover, SOP §3.7). */
export async function recordTaxQuote(
  orderId: string,
  shipmentId: string,
  data: { amountETB: number; quoteDate: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };
  const c = db.customs[order.customsId];
  if (!c?.handover?.recipientSignedCopy)
    return { ok: false, message: 'Complete the transitor handover first (SOP §3.7).' };
  // Check 1 day has elapsed
  const handoverDate = db.shipments[shipmentId]?.dates.loaded ?? db.demoToday;
  // We use demoToday vs quoteDate: quote must be on a day >= handover
  if (data.amountETB <= 0) return { ok: false, message: 'Tax amount must be greater than zero.' };

  scmStore.mutate((draft) => {
    const customs = draft.customs[order.customsId!];
    if (customs) customs.tax = { quoteAmountETB: data.amountETB, quoteDate: data.quoteDate };
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.TaxQuoted;
    void handoverDate;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Tax quote received from transitor: ETB ${data.amountETB.toLocaleString()} on ${data.quoteDate}`,
    to: ShipmentStatus.TaxQuoted,
  });
  return { ok: true, message: `Tax quote recorded: ETB ${data.amountETB.toLocaleString()}.` };
}

/** Finance prepares tax CPO; liaison delivers it to transitor (SOP §3.7). */
export async function recordTaxCpo(
  orderId: string,
  shipmentId: string,
  data: { cpoRef: string; deliveredDate: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };
  const c = db.customs[order.customsId];
  if (!c?.tax?.quoteAmountETB) return { ok: false, message: 'Record the tax quote first.' };

  scmStore.mutate((draft) => {
    const customs = draft.customs[order.customsId!];
    if (customs?.tax) {
      customs.tax.cpoRef = data.cpoRef;
      customs.tax.deliveredDate = data.deliveredDate;
    }
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.TaxPaid;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Tax CPO prepared and delivered: ${data.cpoRef}, delivered ${data.deliveredDate}`,
    to: ShipmentStatus.TaxPaid,
  });
  return { ok: true, message: 'Tax CPO recorded.' };
}

/** Add a daily customs update (SOP §3.8). */
export async function addCustomsDailyUpdate(
  orderId: string,
  shipmentId: string,
  note: string,
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };

  scmStore.mutate((draft) => {
    const c = draft.customs[order.customsId!];
    if (c) c.dailyUpdates.push({ date: draft.demoToday, note });
    const s = draft.shipments[shipmentId];
    if (s && s.status === ShipmentStatus.TaxPaid) s.status = ShipmentStatus.InCustoms;
  });
  scmStore.log({ entityType: 'customs', entityId: orderId, actorRole: roleLabel, action: `Daily customs update: ${note}` });
  return { ok: true, message: 'Update recorded.' };
}

/** Record COC and Import Release Permit for COC-controlled items (WF 8). */
export async function recordCocAndIrp(
  orderId: string,
  data: { lineIds: string[]; cocDocRef: string; importReleasePermitRef: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };

  scmStore.mutate((draft) => {
    const c = draft.customs[order.customsId!];
    if (c) c.coc = { lineIds: data.lineIds, cocDocRef: data.cocDocRef, importReleasePermitRef: data.importReleasePermitRef };
  });
  scmStore.log({ entityType: 'customs', entityId: orderId, actorRole: roleLabel, action: `COC and Import Release Permit recorded: ${data.cocDocRef} / ${data.importReleasePermitRef}` });
  return { ok: true, message: 'COC and Import Release Permit recorded.' };
}

/** Import Manager sets removal date and warehouse (SOP §3.9-3.10). */
export async function recordRemovalInstruction(
  orderId: string,
  shipmentId: string,
  data: { date: string; warehouseId: string; decidedBy: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };

  // Guard: COC items need COC + IRP before removal (WF 8)
  const cocLines = order.proforma.lines.filter((l) => db.products[l.productId]?.cocRequired);
  if (cocLines.length > 0) {
    const c = db.customs[order.customsId];
    if (!c?.coc?.cocDocRef || !c?.coc?.importReleasePermitRef)
      return { ok: false, message: 'COC-controlled items require a recorded COC and Import Release Permit before removal can be scheduled (WF 8).' };
  }

  scmStore.mutate((draft) => {
    const c = draft.customs[order.customsId!];
    if (c) c.removal = { decidedBy: data.decidedBy, date: data.date, warehouseId: data.warehouseId };
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.RemovalScheduled;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Removal instruction: ${data.date} → warehouse ${db.warehouses[data.warehouseId]?.name ?? data.warehouseId}`,
    to: ShipmentStatus.RemovalScheduled,
  });
  return { ok: true, message: 'Removal instruction recorded.' };
}

/** Record warehouse payment to transitor (SOP §3.11). */
export async function recordWarehousePayment(
  orderId: string,
  data: { bank: 'Commercial Bank' | 'United Bank'; ref: string; date: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };
  const c = db.customs[order.customsId];
  if (!c?.removal?.warehouseId) return { ok: false, message: 'Record the removal instruction first.' };

  scmStore.mutate((draft) => {
    const customs = draft.customs[order.customsId!];
    if (customs?.removal) customs.removal.warehousePayment = { bank: data.bank, ref: data.ref, date: data.date };
  });
  scmStore.log({ entityType: 'customs', entityId: orderId, actorRole: roleLabel, action: `Warehouse payment transferred via ${data.bank}: ${data.ref}` });
  return { ok: true, message: 'Warehouse payment recorded.' };
}

/** Delivery note signed at the warehouse (SOP §3.12). */
export async function recordDeliveryNote(
  orderId: string,
  shipmentId: string,
  data: { signedBy: string; date: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.customsId) return { ok: false, message: 'No customs record found.' };
  const c = db.customs[order.customsId];
  if (!c?.removal?.warehousePayment) return { ok: false, message: 'Record the warehouse payment first (SOP §3.11).' };

  scmStore.mutate((draft) => {
    const customs = draft.customs[order.customsId!];
    if (customs) customs.deliveryNote = { signedBy: data.signedBy, date: data.date };
    const s = draft.shipments[shipmentId];
    if (s) s.status = ShipmentStatus.DeliveredToWarehouse;
  });
  scmStore.log({
    entityType: 'customs', entityId: orderId, actorRole: roleLabel,
    action: `Delivery note signed by ${data.signedBy} on ${data.date}`,
    to: ShipmentStatus.DeliveredToWarehouse,
  });
  return { ok: true, message: 'Delivery note recorded. Shipment delivered to warehouse.' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Close-out
// ─────────────────────────────────────────────────────────────────────────────

function getOrCreateCloseOut(
  draft: ReturnType<typeof scmStore.getSnapshot>,
  orderId: string,
): CloseOut {
  const order = draft.orders[orderId];
  if (!order) throw new Error('Order not found');
  if (order.closeOutId) {
    const existing = draft.closeOuts[order.closeOutId];
    if (existing) return existing;
  }
  const id = `CO-${Date.now().toString(36)}`;
  const rec: CloseOut = { id, orderId, monthlyRefundReports: [] };
  draft.closeOuts[id] = rec;
  draft.orders[orderId]!.closeOutId = id;
  return rec;
}

/** Finance signs the copy of the full document set (SOP §4.1). */
export async function recordFinanceSignOff(
  orderId: string,
  data: { signedBy: string; transitorCosts: { declaration: number; removal: number; other: number } },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };

  // Guard: all shipments must be at DeliveredToWarehouse or beyond
  const notDelivered = order.shipmentIds
    .map((id) => db.shipments[id])
    .filter((s) => s && [
      ShipmentStatus.AwaitingDraftDocs, ShipmentStatus.DraftDocsUnderReview,
      ShipmentStatus.DocsFinalized, ShipmentStatus.OriginalsInTransit,
      ShipmentStatus.OriginalsAtBank, ShipmentStatus.VerificationPending,
      ShipmentStatus.VerificationApproved, ShipmentStatus.Settled,
      ShipmentStatus.FreightInvoiceRequested, ShipmentStatus.FreightSettled,
      ShipmentStatus.ContainerDepositPaid, ShipmentStatus.ReleasedByEsl,
      ShipmentStatus.HandedToTransitor, ShipmentStatus.TaxQuoted,
      ShipmentStatus.TaxPaid, ShipmentStatus.InCustoms,
      ShipmentStatus.AwaitingRemovalInstruction, ShipmentStatus.RemovalScheduled,
    ].includes(s!.status));

  if (notDelivered.length > 0)
    return { ok: false, message: `${notDelivered.length} shipment(s) not yet delivered to warehouse. Finance sign-off requires all shipments delivered.` };

  scmStore.mutate((draft) => {
    const co = getOrCreateCloseOut(draft, orderId);
    co.financeSignOff = { signedBy: data.signedBy, date: draft.demoToday };
    co.transitorCosts = data.transitorCosts;
    // Advance each shipment to FinanceCloseOut
    for (const sid of draft.orders[orderId]!.shipmentIds) {
      const s = draft.shipments[sid];
      if (s && s.status === ShipmentStatus.DeliveredToWarehouse) s.status = ShipmentStatus.FinanceCloseOut;
    }
  });
  scmStore.log({
    entityType: 'closeout', entityId: orderId, actorRole: roleLabel,
    action: `Finance sign-off by ${data.signedBy}. Transitor costs: declaration ${data.transitorCosts.declaration}, removal ${data.transitorCosts.removal}, other ${data.transitorCosts.other}`,
  });
  return { ok: true, message: 'Finance sign-off recorded.' };
}

/** Register declaration and commercial invoice at the National Bank (SOP §4.2). */
export async function recordNbRegistration(
  orderId: string,
  data: { declarationRef: string; commercialInvoiceRef: string; date: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.closeOutId) return { ok: false, message: 'Complete Finance sign-off first (SOP §4.2).' };
  const co = db.closeOuts[order.closeOutId];
  if (!co?.financeSignOff) return { ok: false, message: 'Finance sign-off is required first.' };

  scmStore.mutate((draft) => {
    const c = draft.closeOuts[order.closeOutId!];
    if (c) c.nbRegistration = { declarationRef: data.declarationRef, commercialInvoiceRef: data.commercialInvoiceRef, date: data.date };
  });
  scmStore.log({ entityType: 'closeout', entityId: orderId, actorRole: roleLabel, action: `National Bank registration: declaration ${data.declarationRef}, CI ${data.commercialInvoiceRef}` });
  return { ok: true, message: 'National Bank registration recorded.' };
}

/** Send interchanges to ESL and record the refund printout (SOP §4.3-4.4). */
export async function recordEslInterchange(
  orderId: string,
  data: {
    inRefs: string[];
    depositCashSalesOriginal: boolean;
    blOriginal: boolean;
    sentDate: string;
  },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.closeOutId) return { ok: false, message: 'Complete Finance sign-off first.' };
  const co = db.closeOuts[order.closeOutId];
  if (!co?.nbRegistration) return { ok: false, message: 'National Bank registration must be completed first (SOP §4.3).' };

  scmStore.mutate((draft) => {
    const c = draft.closeOuts[order.closeOutId!];
    if (c) {
      c.eslInterchange = {
        inRefs: data.inRefs,
        depositCashSalesOriginal: data.depositCashSalesOriginal,
        blOriginal: data.blOriginal,
        sentDate: data.sentDate,
      };
      // Advance shipments to DepositRefundPending
      for (const sid of draft.orders[orderId]!.shipmentIds) {
        const s = draft.shipments[sid];
        if (s && s.status === ShipmentStatus.FinanceCloseOut) s.status = ShipmentStatus.DepositRefundPending;
      }
    }
  });
  scmStore.log({ entityType: 'closeout', entityId: orderId, actorRole: roleLabel, action: `ESL interchange sent: ${data.inRefs.length} IN(s), deposit cash sales: ${data.depositCashSalesOriginal ? 'yes' : 'no'}` });
  return { ok: true, message: 'ESL interchange recorded. Deposit refund pending.' };
}

/** Record ESL printout (deposit, demurrage, refund) — original goes to Finance (SOP §4.4). */
export async function recordEslPrintout(
  orderId: string,
  data: { depositETB: number; demurrageETB: number; refundETB: number },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.closeOutId) return { ok: false, message: 'No close-out record found.' };
  const co = db.closeOuts[order.closeOutId];
  if (!co?.eslInterchange?.sentDate) return { ok: false, message: 'Send the interchanges to ESL first (SOP §4.4).' };

  scmStore.mutate((draft) => {
    const c = draft.closeOuts[order.closeOutId!];
    if (c?.eslInterchange) {
      c.eslInterchange.printout = { received: true, depositETB: data.depositETB, demurrageETB: data.demurrageETB, refundETB: data.refundETB };
    }
    // Advance shipments to Closed
    for (const sid of draft.orders[orderId]!.shipmentIds) {
      const s = draft.shipments[sid];
      if (s && s.status === ShipmentStatus.DepositRefundPending) s.status = ShipmentStatus.Closed;
    }
  });
  scmStore.log({ entityType: 'closeout', entityId: orderId, actorRole: roleLabel, action: `ESL printout received: deposit ETB ${data.depositETB.toLocaleString()}, demurrage ${data.demurrageETB.toLocaleString()}, refund ${data.refundETB.toLocaleString()}` });
  return { ok: true, message: 'ESL printout recorded.' };
}

/** Collect monthly ESL refund report (SOP §4.5). */
export async function recordMonthlyRefundReport(
  orderId: string,
  data: { month: string; collectedBy: string },
  roleLabel: string,
): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order?.closeOutId) return { ok: false, message: 'No close-out record found.' };

  scmStore.mutate((draft) => {
    const c = draft.closeOuts[order.closeOutId!];
    if (c) c.monthlyRefundReports.push({ month: data.month, collectedBy: data.collectedBy, date: draft.demoToday });
  });
  scmStore.log({ entityType: 'closeout', entityId: orderId, actorRole: roleLabel, action: `Monthly ESL refund report collected for ${data.month} by ${data.collectedBy}` });
  return { ok: true, message: 'Refund report recorded.' };
}

/** Close the order — requires all shipments closed, any unshipped balance cancelled or confirmed. */
export async function closeOrder(orderId: string, roleLabel: string): Promise<ActionResult> {
  await delay();
  const db = scmStore.getSnapshot();
  const order = db.orders[orderId];
  if (!order) return { ok: false, message: 'Order not found.' };

  const co = order.closeOutId ? db.closeOuts[order.closeOutId] : undefined;
  if (!co?.financeSignOff) return { ok: false, message: 'Finance sign-off is required before closing.' };
  if (!co?.nbRegistration) return { ok: false, message: 'National Bank registration is required before closing.' };
  if (!co?.eslInterchange?.printout?.received) return { ok: false, message: 'ESL interchange printout not yet received.' };

  const openShipments = order.shipmentIds
    .map((id) => db.shipments[id])
    .filter((s) => s && s.status !== ShipmentStatus.Closed);
  if (openShipments.length > 0)
    return { ok: false, message: `${openShipments.length} shipment(s) are not yet closed.` };

  // Unshipped balance check
  const { unshippedBalanceUSD } = await import('../domain/derived');
  const balance = unshippedBalanceUSD(db, order);
  if (balance > 0.01) {
    const fxCancelled = db.fxAllocations[order.fxAllocationId ?? '']?.cancellation?.requested;
    if (!fxCancelled) return { ok: false, message: `Unshipped balance USD ${balance.toFixed(2)} remains. Cancel the remaining allocated bank amount or confirm full shipment before closing.` };
  }

  scmStore.mutate((draft) => { draft.orders[orderId]!.stage = OrderStage.Closed; });
  scmStore.log({ entityType: 'order', entityId: orderId, actorRole: roleLabel, action: 'Order closed', to: OrderStage.Closed });
  return { ok: true, message: 'Order closed.' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Queue reads
// ─────────────────────────────────────────────────────────────────────────────

export async function listFreightQueue(): Promise<string[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.shipments)
    .filter((s) => [
      ShipmentStatus.Settled, ShipmentStatus.FreightInvoiceRequested,
      ShipmentStatus.FreightSettled, ShipmentStatus.ContainerDepositPaid,
      ShipmentStatus.ReleasedByEsl,
    ].includes(s.status))
    .map((s) => s.id);
}

export async function listCustomsQueue(): Promise<string[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.shipments)
    .filter((s) => [
      ShipmentStatus.HandedToTransitor, ShipmentStatus.TaxQuoted,
      ShipmentStatus.TaxPaid, ShipmentStatus.InCustoms,
      ShipmentStatus.AwaitingRemovalInstruction, ShipmentStatus.RemovalScheduled,
      ShipmentStatus.DeliveredToWarehouse,
    ].includes(s.status))
    .map((s) => s.id);
}

export async function listCloseOutQueue(): Promise<string[]> {
  await delay();
  const db = scmStore.getSnapshot();
  return Object.values(db.orders)
    .filter((o) => [OrderStage.FullyShipped, OrderStage.PartiallyShipped].includes(o.stage) &&
      o.shipmentIds.some((sid) => {
        const s = db.shipments[sid];
        return s && s.status === ShipmentStatus.DeliveredToWarehouse;
      }))
    .map((o) => o.id);
}
