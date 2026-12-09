/**
 * Config-driven state machine for Order stages.
 * Every transition is an edge in this map.
 * Guards are evaluated at call time against the live db context (see guards.ts).
 */
import { OrderStage, PaymentTerm } from './enums';

export interface Transition {
  from: OrderStage;
  to: OrderStage;
  /** ID of the guard function (defined in guards.ts). */
  guard: string;
  /** Label shown to the user. */
  label: string;
  /** Whether this transition is irreversible (triggers Modal.confirm). */
  destructive?: boolean;
}

export const ORDER_TRANSITIONS: Transition[] = [
  { from: OrderStage.Draft, to: OrderStage.PendingMgmtApproval, guard: 'PROFORMA_COMPLETE', label: 'Submit for Management Approval' },
  { from: OrderStage.PendingMgmtApproval, to: OrderStage.Approved, guard: 'MGMT_APPROVAL', label: 'Approve Proforma' },
  { from: OrderStage.Approved, to: OrderStage.FxRequested, guard: 'BANK_CHOSEN', label: 'Submit FX Request' },
  { from: OrderStage.FxRequested, to: OrderStage.MarginRequested, guard: 'MARGIN_NEEDED', label: 'Submit Margin Request' },
  { from: OrderStage.FxRequested, to: OrderStage.FxApproved, guard: 'FX_APPROVAL_RECORDED', label: 'Record FX Approval' },
  { from: OrderStage.FxRequested, to: OrderStage.InsuranceRequested, guard: 'FX_REQUESTED', label: 'Submit Insurance Request' },
  { from: OrderStage.MarginRequested, to: OrderStage.FxApproved, guard: 'FX_APPROVAL_RECORDED', label: 'Record FX Approval' },
  { from: OrderStage.FxApproved, to: OrderStage.FxRegisteredEsw, guard: 'FX_IN_WINDOW', label: 'Register on ESW' },
  // Insurance runs in parallel (GAP-1 resolved: enabled once the FX request is submitted)
  { from: OrderStage.FxRequested, to: OrderStage.InsuranceRequested, guard: 'FX_REQUESTED', label: 'Submit Insurance Request' },
  { from: OrderStage.FxApproved, to: OrderStage.InsuranceRequested, guard: 'FX_REQUESTED', label: 'Submit Insurance Request' },
  { from: OrderStage.FxRegisteredEsw, to: OrderStage.InsuranceRequested, guard: 'FX_REQUESTED', label: 'Submit Insurance Request' },
  { from: OrderStage.InsuranceRequested, to: OrderStage.InsuranceApproved, guard: 'INSURANCE_APPROVAL_RECORDED', label: 'Record Insurance Approval' },
  { from: OrderStage.InsuranceRequested, to: OrderStage.FxApproved, guard: 'FX_APPROVAL_RECORDED', label: 'Record FX Approval' },
  { from: OrderStage.InsuranceApproved, to: OrderStage.FxApproved, guard: 'FX_APPROVAL_RECORDED', label: 'Record FX Approval' },
  { from: OrderStage.InsuranceApproved, to: OrderStage.FxRegisteredEsw, guard: 'FX_IN_WINDOW', label: 'Register on ESW' },
  { from: OrderStage.InsuranceRequested, to: OrderStage.FxRegisteredEsw, guard: 'FX_IN_WINDOW', label: 'Register on ESW' },
  // Permit: dual gate (FX approved + registered, AND insurance approved)
  { from: OrderStage.InsuranceApproved, to: OrderStage.PermitRequested, guard: 'PERMIT_DUAL_GATE', label: 'Submit Bank Permit Request' },
  { from: OrderStage.FxRegisteredEsw, to: OrderStage.PermitRequested, guard: 'PERMIT_DUAL_GATE', label: 'Submit Bank Permit Request' },
  { from: OrderStage.FxRegisteredEsw, to: OrderStage.InsuranceApproved, guard: 'INSURANCE_APPROVAL_RECORDED', label: 'Record Insurance Approval' },
  { from: OrderStage.FxApproved, to: OrderStage.InsuranceApproved, guard: 'INSURANCE_APPROVAL_RECORDED', label: 'Record Insurance Approval' },
  { from: OrderStage.PermitRequested, to: OrderStage.PermitApproved, guard: 'PERMIT_APPROVAL_RECORDED', label: 'Record Permit Approval' },
  // CAD path
  { from: OrderStage.PermitApproved, to: OrderStage.CadPermitSent, guard: 'CAD_TERM', label: 'Send Permit to Supplier' },
  // LC path
  { from: OrderStage.PermitApproved, to: OrderStage.LcDraftWithBeneficiary, guard: 'LC_TERM', label: 'Request Draft LC from Bank' },
  { from: OrderStage.LcDraftWithBeneficiary, to: OrderStage.LcCorrections, guard: 'LC_FEEDBACK_RECEIVED', label: 'Record Corrections' },
  { from: OrderStage.LcCorrections, to: OrderStage.FinalLcIssued, guard: 'LC_ONE_DAY_WAIT', label: 'Record Final LC Issued' },
  { from: OrderStage.FinalLcIssued, to: OrderStage.LcSent, guard: 'FINAL_LC_PRESENT', label: 'Send Final LC to Beneficiary' },
  // TT path (Proposed, GAP-4)
  { from: OrderStage.Approved, to: OrderStage.TtApproved, guard: 'TT_TERM_AND_CAP', label: 'Record TT Approval' },
  { from: OrderStage.TtApproved, to: OrderStage.BankTtRequested, guard: 'ALWAYS', label: 'Submit TT Request to Bank' },
  { from: OrderStage.BankTtRequested, to: OrderStage.TtPaymentConfirmed, guard: 'ALWAYS', label: 'Record Payment Confirmation' },
  { from: OrderStage.TtPaymentConfirmed, to: OrderStage.AwaitingShipment, guard: 'ALWAYS', label: 'Move to Awaiting Shipment' },
  // Merge into Awaiting Shipment
  { from: OrderStage.CadPermitSent, to: OrderStage.AwaitingShipment, guard: 'ALWAYS', label: 'Move to Awaiting Shipment' },
  { from: OrderStage.LcSent, to: OrderStage.AwaitingShipment, guard: 'ALWAYS', label: 'Move to Awaiting Shipment' },
  // Shipping
  { from: OrderStage.AwaitingShipment, to: OrderStage.PartiallyShipped, guard: 'HAS_SHIPMENT', label: 'Mark Partially Shipped' },
  { from: OrderStage.PartiallyShipped, to: OrderStage.FullyShipped, guard: 'ALL_LINES_SHIPPED', label: 'Mark Fully Shipped' },
  { from: OrderStage.PartiallyShipped, to: OrderStage.BalanceCancellationRequested, guard: 'CANCELLATION_GUARD', label: 'Request Balance Cancellation', destructive: true },
  { from: OrderStage.FullyShipped, to: OrderStage.Closed, guard: 'CLOSE_OUT_COMPLETE', label: 'Close Order', destructive: true },
  { from: OrderStage.BalanceCancellationRequested, to: OrderStage.Closed, guard: 'CLOSE_OUT_COMPLETE', label: 'Close Order', destructive: true },
];

/** Returns allowed transitions from a given stage for a given payment term. */
export function allowedTransitions(stage: OrderStage, paymentTerm: PaymentTerm): Transition[] {
  return ORDER_TRANSITIONS.filter((t) => {
    if (t.from !== stage) return false;
    // Filter payment-term-specific stages
    const cadOnly = [OrderStage.CadPermitSent];
    const lcOnly = [
      OrderStage.LcDraftWithBeneficiary,
      OrderStage.LcCorrections,
      OrderStage.FinalLcIssued,
      OrderStage.LcSent,
    ];
    const ttOnly = [OrderStage.TtApproved, OrderStage.BankTtRequested, OrderStage.TtPaymentConfirmed];
    if (cadOnly.includes(t.to) && paymentTerm !== PaymentTerm.CAD) return false;
    if (lcOnly.includes(t.to) && paymentTerm !== PaymentTerm.LC) return false;
    if (ttOnly.includes(t.to) && paymentTerm !== PaymentTerm.TT) return false;
    return true;
  });
}
