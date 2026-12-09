import { ShipmentStatus } from './enums';

/** Ordered pipeline; a shipment moves strictly forward (loops: Amendment Requested / Revision Requested). */
export const SHIPMENT_FLOW: ShipmentStatus[] = [
  ShipmentStatus.AwaitingDraftDocs,
  ShipmentStatus.DraftDocsUnderReview,
  ShipmentStatus.AmendmentRequested,
  ShipmentStatus.DocsFinalized,
  ShipmentStatus.OriginalsInTransit,
  ShipmentStatus.OriginalsAtBank,
  ShipmentStatus.VerificationPending,
  ShipmentStatus.RevisionRequested,
  ShipmentStatus.VerificationApproved,
  ShipmentStatus.SettlementDecisionPending,
  ShipmentStatus.Settled,
  ShipmentStatus.FreightInvoiceRequested,
  ShipmentStatus.FreightSettled,
  ShipmentStatus.ContainerDepositPaid,
  ShipmentStatus.ReleasedByEsl,
  ShipmentStatus.HandedToTransitor,
  ShipmentStatus.TaxQuoted,
  ShipmentStatus.TaxPaid,
  ShipmentStatus.InCustoms,
  ShipmentStatus.AwaitingRemovalInstruction,
  ShipmentStatus.RemovalScheduled,
  ShipmentStatus.DeliveredToWarehouse,
  ShipmentStatus.Received,
  ShipmentStatus.FinanceCloseOut,
  ShipmentStatus.DepositRefundPending,
  ShipmentStatus.Closed,
];

/** Allowed next statuses. Amendment/Revision loop back into the review stage. */
const NEXT: Partial<Record<ShipmentStatus, ShipmentStatus[]>> = {
  [ShipmentStatus.AwaitingDraftDocs]: [ShipmentStatus.DraftDocsUnderReview],
  [ShipmentStatus.DraftDocsUnderReview]: [ShipmentStatus.AmendmentRequested, ShipmentStatus.DocsFinalized],
  [ShipmentStatus.AmendmentRequested]: [ShipmentStatus.DraftDocsUnderReview],
  [ShipmentStatus.DocsFinalized]: [ShipmentStatus.OriginalsInTransit],
  [ShipmentStatus.OriginalsInTransit]: [ShipmentStatus.OriginalsAtBank],
  [ShipmentStatus.OriginalsAtBank]: [ShipmentStatus.VerificationPending],
  [ShipmentStatus.VerificationPending]: [ShipmentStatus.RevisionRequested, ShipmentStatus.VerificationApproved],
  [ShipmentStatus.RevisionRequested]: [ShipmentStatus.VerificationPending],
  [ShipmentStatus.VerificationApproved]: [ShipmentStatus.SettlementDecisionPending],
  [ShipmentStatus.SettlementDecisionPending]: [ShipmentStatus.Settled],
  [ShipmentStatus.Settled]: [ShipmentStatus.FreightInvoiceRequested],
  [ShipmentStatus.FreightInvoiceRequested]: [ShipmentStatus.FreightSettled],
  [ShipmentStatus.FreightSettled]: [ShipmentStatus.ContainerDepositPaid],
  [ShipmentStatus.ContainerDepositPaid]: [ShipmentStatus.ReleasedByEsl],
  [ShipmentStatus.ReleasedByEsl]: [ShipmentStatus.HandedToTransitor],
  [ShipmentStatus.HandedToTransitor]: [ShipmentStatus.TaxQuoted],
  [ShipmentStatus.TaxQuoted]: [ShipmentStatus.TaxPaid],
  [ShipmentStatus.TaxPaid]: [ShipmentStatus.InCustoms],
  [ShipmentStatus.InCustoms]: [ShipmentStatus.AwaitingRemovalInstruction],
  [ShipmentStatus.AwaitingRemovalInstruction]: [ShipmentStatus.RemovalScheduled],
  [ShipmentStatus.RemovalScheduled]: [ShipmentStatus.DeliveredToWarehouse],
  [ShipmentStatus.DeliveredToWarehouse]: [ShipmentStatus.Received],
  [ShipmentStatus.Received]: [ShipmentStatus.FinanceCloseOut],
  [ShipmentStatus.FinanceCloseOut]: [ShipmentStatus.DepositRefundPending],
  [ShipmentStatus.DepositRefundPending]: [ShipmentStatus.Closed],
};

export function nextShipmentStatuses(current: ShipmentStatus): ShipmentStatus[] {
  return NEXT[current] ?? [];
}

export function shipmentStatusIndex(status: ShipmentStatus): number {
  return SHIPMENT_FLOW.indexOf(status);
}
