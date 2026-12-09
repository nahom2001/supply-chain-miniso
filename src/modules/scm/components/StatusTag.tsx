import React from 'react';
import { Tag, Tooltip } from 'antd';
import { OrderStage, ShipmentStatus, FxAllocationState, DiscrepancySeverity, DiscrepancyStatus } from '../domain/enums';

type StatusInput =
  | OrderStage
  | ShipmentStatus
  | FxAllocationState
  | DiscrepancySeverity
  | DiscrepancyStatus
  | string;

interface TintEntry {
  bg: string;
  color: string;
  text?: string;
}

/**
 * Single source of truth for status → soft-tint style.
 * Soft-tinted backgrounds with matching text — matches K.Mikedem ERP tag style.
 */
const STATUS_TINTS: Record<string, TintEntry> = {
  // ── Order stages ──────────────────────────────────────────────────────────
  [OrderStage.Draft]:                      { bg: '#F3F4F6', color: '#6B7A99' },
  [OrderStage.PendingMgmtApproval]:        { bg: '#FEF3C7', color: '#92400E' },
  [OrderStage.Approved]:                   { bg: '#D1FAE5', color: '#065F46' },
  [OrderStage.FxRequested]:                { bg: '#DBEAFE', color: '#1E40AF' },
  [OrderStage.MarginRequested]:            { bg: '#DBEAFE', color: '#1E40AF' },
  [OrderStage.FxApproved]:                 { bg: '#EDE9FE', color: '#4C1D95' },
  [OrderStage.FxRegisteredEsw]:            { bg: '#EDE9FE', color: '#4C1D95' },
  [OrderStage.InsuranceRequested]:         { bg: '#E0E7FF', color: '#3730A3' },
  [OrderStage.InsuranceApproved]:          { bg: '#D1FAE5', color: '#065F46' },
  [OrderStage.PermitRequested]:            { bg: '#FEE2E2', color: '#991B1B' },
  [OrderStage.PermitApproved]:             { bg: '#D1FAE5', color: '#065F46' },
  [OrderStage.CadPermitSent]:              { bg: '#FEF9C3', color: '#713F12' },
  [OrderStage.LcDraftWithBeneficiary]:     { bg: '#FEF9C3', color: '#713F12' },
  [OrderStage.LcCorrections]:              { bg: '#FEF9C3', color: '#713F12' },
  [OrderStage.FinalLcIssued]:              { bg: '#FEF9C3', color: '#713F12' },
  [OrderStage.LcSent]:                     { bg: '#FEF9C3', color: '#713F12' },
  [OrderStage.TtApproved]:                 { bg: '#FCE7F3', color: '#831843' },
  [OrderStage.BankTtRequested]:            { bg: '#FCE7F3', color: '#831843' },
  [OrderStage.TtPaymentConfirmed]:         { bg: '#FCE7F3', color: '#831843' },
  [OrderStage.AwaitingShipment]:           { bg: '#ECFDF5', color: '#064E3B' },
  [OrderStage.PartiallyShipped]:           { bg: '#DBEAFE', color: '#1E40AF', text: 'Partially Shipped' },
  [OrderStage.FullyShipped]:               { bg: '#D1FAE5', color: '#065F46' },
  [OrderStage.BalanceCancellationRequested]: { bg: '#FEF3C7', color: '#92400E' },
  [OrderStage.Cancelled]:                  { bg: '#FEE2E2', color: '#991B1B' },
  [OrderStage.Closed]:                     { bg: '#F3F4F6', color: '#6B7A99', text: 'Closed' },
  // Note: ShipmentStatus.Closed resolves to the same string 'Closed' as OrderStage.Closed — one entry covers both.
  // ── Shipment stages ───────────────────────────────────────────────────────
  [ShipmentStatus.AwaitingDraftDocs]:      { bg: '#F3F4F6', color: '#6B7A99' },
  [ShipmentStatus.DraftDocsUnderReview]:   { bg: '#DBEAFE', color: '#1E40AF' },
  [ShipmentStatus.AmendmentRequested]:     { bg: '#FEF3C7', color: '#92400E' },
  [ShipmentStatus.DocsFinalized]:          { bg: '#CCFBF1', color: '#065F46' },
  [ShipmentStatus.OriginalsInTransit]:     { bg: '#DBEAFE', color: '#1E40AF' },
  [ShipmentStatus.OriginalsAtBank]:        { bg: '#EDE9FE', color: '#4C1D95' },
  [ShipmentStatus.VerificationPending]:    { bg: '#FEF3C7', color: '#92400E' },
  [ShipmentStatus.RevisionRequested]:      { bg: '#FEE2E2', color: '#991B1B' },
  [ShipmentStatus.VerificationApproved]:   { bg: '#D1FAE5', color: '#065F46' },
  [ShipmentStatus.SettlementDecisionPending]: { bg: '#FEF9C3', color: '#713F12' },
  [ShipmentStatus.Settled]:                { bg: '#D1FAE5', color: '#065F46' },
  [ShipmentStatus.FreightInvoiceRequested]: { bg: '#DBEAFE', color: '#1E40AF' },
  [ShipmentStatus.FreightSettled]:         { bg: '#CCFBF1', color: '#065F46' },
  [ShipmentStatus.ContainerDepositPaid]:   { bg: '#EDE9FE', color: '#4C1D95' },
  [ShipmentStatus.ReleasedByEsl]:          { bg: '#ECFDF5', color: '#064E3B' },
  [ShipmentStatus.HandedToTransitor]:      { bg: '#DBEAFE', color: '#1E40AF' },
  [ShipmentStatus.TaxQuoted]:              { bg: '#FEF3C7', color: '#92400E' },
  [ShipmentStatus.TaxPaid]:               { bg: '#D1FAE5', color: '#065F46' },
  [ShipmentStatus.InCustoms]:             { bg: '#DBEAFE', color: '#1E40AF' },
  [ShipmentStatus.AwaitingRemovalInstruction]: { bg: '#FEF3C7', color: '#92400E' },
  [ShipmentStatus.RemovalScheduled]:       { bg: '#CCFBF1', color: '#065F46' },
  [ShipmentStatus.DeliveredToWarehouse]:   { bg: '#D1FAE5', color: '#065F46' },
  [ShipmentStatus.Received]:              { bg: '#D1FAE5', color: '#065F46', text: 'Received (GRN)' },
  [ShipmentStatus.FinanceCloseOut]:        { bg: '#EDE9FE', color: '#4C1D95' },
  [ShipmentStatus.DepositRefundPending]:   { bg: '#FEF9C3', color: '#713F12' },
  // ── FX state ──────────────────────────────────────────────────────────────
  [FxAllocationState.Active]:             { bg: '#D1FAE5', color: '#065F46' },
  [FxAllocationState.ExpiringSoon]:        { bg: '#FEF3C7', color: '#92400E', text: 'Expiring Soon' },
  [FxAllocationState.Expired]:            { bg: '#FEE2E2', color: '#991B1B', text: 'Expired' },
  // ── Discrepancy severity ──────────────────────────────────────────────────
  [DiscrepancySeverity.Info]:              { bg: '#DBEAFE', color: '#1E40AF' },
  [DiscrepancySeverity.Warn]:              { bg: '#FEF3C7', color: '#92400E' },
  [DiscrepancySeverity.Fail]:              { bg: '#FEE2E2', color: '#991B1B' },
  // ── Discrepancy status ────────────────────────────────────────────────────
  [DiscrepancyStatus.Open]:               { bg: '#FEE2E2', color: '#991B1B' },
  [DiscrepancyStatus.RevisionRequested]:  { bg: '#FEF3C7', color: '#92400E' },
  [DiscrepancyStatus.Resolved]:           { bg: '#D1FAE5', color: '#065F46' },
  [DiscrepancyStatus.AcceptedWithReason]: { bg: '#F3F4F6', color: '#6B7A99' },
};

interface StatusTagProps {
  status: StatusInput;
  tooltip?: string;
}

const StatusTag: React.FC<StatusTagProps> = ({ status, tooltip }) => {
  const entry = STATUS_TINTS[status as string] ?? { bg: '#F3F4F6', color: '#6B7A99' };
  const label = entry.text ?? (status as string);
  const tag = (
    <Tag
      bordered={false}
      style={{
        backgroundColor: entry.bg,
        color: entry.color,
        fontWeight: 500,
        fontSize: 12,
        borderRadius: 6,
        margin: 0,
      }}
    >
      {label}
    </Tag>
  );
  if (tooltip) return <Tooltip title={tooltip}>{tag}</Tooltip>;
  return tag;
};

export default StatusTag;
