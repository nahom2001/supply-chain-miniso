import { PaymentTerm, Role } from './enums';
import {
  daysBetween,
  fxOf,
  fxValidUntil,
  proformaTotalUSD,
  remainingForLine,
  validatePaymentTerm,
} from './derived';
import type { ImportOrder, ScmDb } from './types';

export interface GuardResult {
  ok: boolean;
  reason?: string;
}

export type GuardFn = (db: ScmDb, order: ImportOrder) => GuardResult;

const ok: GuardResult = { ok: true };
const fail = (reason: string): GuardResult => ({ ok: false, reason });

const insuranceOf = (db: ScmDb, order: ImportOrder) =>
  order.insurancePolicyId ? db.insurancePolicies[order.insurancePolicyId] : undefined;

const permitOf = (db: ScmDb, order: ImportOrder) =>
  order.permitId ? db.bankPermits[order.permitId] : undefined;

const lcOf = (db: ScmDb, order: ImportOrder) =>
  order.lcId ? db.lettersOfCredit[order.lcId] : undefined;

/**
 * Guards read `db.demoToday` as "today" so the demo date control affects every countdown and
 * the "one day later" LC rule.
 */
export const GUARDS: Record<string, GuardFn> = {
  ALWAYS: () => ok,

  PROFORMA_COMPLETE: (_db, order) => {
    if (order.proforma.lines.length === 0) return fail('Add at least one proforma line.');
    if (order.proforma.lines.some((l) => l.qty <= 0 || l.unitPriceUSD <= 0))
      return fail('Every proforma line needs a quantity and a unit price.');
    const term = validatePaymentTerm(order.paymentTerm, proformaTotalUSD(order));
    if (!term.ok) return fail(term.reason ?? 'Invalid payment term.');
    return ok;
  },

  MGMT_APPROVAL: (_db, order) =>
    order.managementApproval ? ok : fail('Higher Management approval has not been recorded.'),

  BANK_CHOSEN: (_db, order) => (order.bankId ? ok : fail('The Import Manager must choose the bank first.')),

  MARGIN_NEEDED: (_db, order) => {
    const fx = fxOf(_db, order);
    if (!fx?.margin?.needed) return fail('The Import Manager has not requested a margin request.');
    return ok;
  },

  FX_REQUESTED: (_db, order) => (fxOf(_db, order) ? ok : fail('Submit the FX request first.')),

  FX_APPROVAL_RECORDED: (_db, order) => {
    const fx = fxOf(_db, order);
    if (!fx) return fail('Submit the FX request first.');
    if (!fx.approval) return fail('The bank has not approved the FX request yet.');
    if (fx.margin?.needed && !fx.margin.status)
      return fail('Check that the margin request has been approved (SOP §1.5).');
    return ok;
  },

  /** ESW registration must fall inside the 15-day window; reads db.demoToday. */
  FX_IN_WINDOW: (db, order) => {
    const fx = fxOf(db, order);
    if (!fx?.approval) return fail('Record the FX approval first.');
    const until = fxValidUntil(fx);
    if (!until) return fail('FX approval date missing.');
    if (daysBetween(db.demoToday, until) < 0)
      return fail(`FX allocation expired on ${until}. Request a new allocation.`);
    return ok;
  },

  INSURANCE_APPROVAL_RECORDED: (_db, order) => {
    const ins = insuranceOf(_db, order);
    if (!ins) return fail('Submit the insurance request first.');
    if (!ins.policyNo) return fail('The insurer has not approved / issued the policy yet.');
    return ok;
  },

  PERMIT_DUAL_GATE: (db, order) => {
    const fx = fxOf(db, order);
    if (!fx?.approval) return fail('FX approval is required before the bank permit request.');
    if (!fx.eswRegistration) return fail('Register the FX approval on ESW first.');
    const ins = insuranceOf(db, order);
    if (!ins?.policyNo) return fail('Approved marine cargo insurance must be attached to the permit request.');
    return ok;
  },

  PERMIT_APPROVAL_RECORDED: (_db, order) => {
    const permit = permitOf(_db, order);
    if (!permit?.permitNo) return fail('The bank has not approved the import permit yet.');
    return ok;
  },

  CAD_TERM: (db, order) => {
    if (order.paymentTerm !== PaymentTerm.CAD) return fail('This action applies to CAD orders only.');
    const permit = permitOf(db, order);
    if (!permit?.permitNo) return fail('Cannot send the permit to the supplier before it is approved.');
    return ok;
  },

  LC_TERM: (_db, order) =>
    order.paymentTerm === PaymentTerm.LC ? ok : fail('This action applies to LC orders only.'),

  LC_FEEDBACK_RECEIVED: (db, order) => {
    const lc = lcOf(db, order);
    if (!lc?.beneficiaryReview?.received) return fail('Beneficiary feedback on the draft LC has not been recorded.');
    return ok;
  },

  /** Reads db.demoToday so "+1 day" in the demo header unlocks this guard. */
  LC_ONE_DAY_WAIT: (db, order) => {
    const lc = lcOf(db, order);
    const sent = lc?.corrections?.sentDate;
    if (!sent) return fail('Record the LC corrections sent to the bank first.');
    if (daysBetween(sent, db.demoToday) < 1)
      return fail(`Ask the bank for the final LC one day later (SOP §1.11). Advance the demo date to unlock.`);
    return ok;
  },

  FINAL_LC_PRESENT: (db, order) => {
    const lc = lcOf(db, order);
    if (!lc?.finalRef) return fail('The final LC has not been issued.');
    return ok;
  },

  TT_TERM_AND_CAP: (_db, order) => {
    if (order.paymentTerm !== PaymentTerm.TT) return fail('This action applies to TT orders only.');
    const term = validatePaymentTerm(PaymentTerm.TT, proformaTotalUSD(order));
    return term.ok ? ok : fail(term.reason ?? 'TT cap exceeded.');
  },

  HAS_SHIPMENT: (_db, order) =>
    order.shipmentIds.length > 0 ? ok : fail('Create at least one shipment first.'),

  ALL_LINES_SHIPPED: (db, order) => {
    const pending = order.proforma.lines.filter((l) => remainingForLine(db, order, l) > 0);
    if (pending.length > 0)
      return fail(`Unshipped quantity remains on ${pending.length} line(s).`);
    return ok;
  },

  CANCELLATION_GUARD: (db, order) => {
    const total = proformaTotalUSD(order);
    const shipped = order.shipmentIds
      .map((id) => db.shipments[id])
      .filter(Boolean)
      .reduce((s, sh) => s + (sh ? sh.lines.reduce((t, l) => t + l.qty * l.unitPriceUSD, 0) : 0), 0);
    if (shipped >= total) return fail('Balance cancellation applies only when shipped is less than proforma.');
    const fx = fxOf(db, order);
    if (!fx?.cancellation?.supplierConfirmationRef)
      return fail('A recorded supplier confirmation that nothing more will ship is required.');
    return ok;
  },

  CLOSE_OUT_COMPLETE: (db, order) => {
    const co = order.closeOutId ? db.closeOuts[order.closeOutId] : undefined;
    if (!co?.financeSignOff) return fail('Finance has not signed off the document set yet.');
    if (!co?.nbRegistration) return fail('National Bank registration is pending.');
    if (!co?.eslInterchange?.printout?.received) return fail('ESL interchange printout not received yet.');
    return ok;
  },
};

export const TRANSITION_ROLES: Record<string, Role[]> = {
  ALWAYS: [Role.OperationsManager, Role.ImportManager],
  PROFORMA_COMPLETE: [Role.OperationsManager],
  MGMT_APPROVAL: [Role.HigherManagement],
  BANK_CHOSEN: [Role.OperationsManager],
  MARGIN_NEEDED: [Role.OperationsManager],
  FX_REQUESTED: [Role.OperationsManager],
  FX_APPROVAL_RECORDED: [Role.OperationsManager],
  FX_IN_WINDOW: [Role.OperationsManager],
  INSURANCE_APPROVAL_RECORDED: [Role.OperationsManager],
  PERMIT_DUAL_GATE: [Role.OperationsManager],
  PERMIT_APPROVAL_RECORDED: [Role.OperationsManager],
  CAD_TERM: [Role.OperationsManager, Role.Liaison],
  LC_TERM: [Role.OperationsManager],
  LC_FEEDBACK_RECEIVED: [Role.OperationsManager],
  LC_ONE_DAY_WAIT: [Role.OperationsManager],
  FINAL_LC_PRESENT: [Role.OperationsManager],
  TT_TERM_AND_CAP: [Role.OperationsManager],
  HAS_SHIPMENT: [Role.OperationsManager],
  ALL_LINES_SHIPPED: [Role.OperationsManager],
  CANCELLATION_GUARD: [Role.ImportManager],
  CLOSE_OUT_COMPLETE: [Role.Finance],
};

export function guardFor(name: string): GuardFn {
  return GUARDS[name] ?? (() => fail(`Unknown guard: ${name}`));
}
