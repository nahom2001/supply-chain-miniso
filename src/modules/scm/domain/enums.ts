/** Demo roles shown in the header "Viewing as" switcher (a demo control, NOT authentication). */
export enum Role {
  ImportManager = 'IMPORT_MANAGER',
  OperationsManager = 'OPERATIONS_MANAGER',
  HigherManagement = 'HIGHER_MANAGEMENT',
  Finance = 'FINANCE',
  Liaison = 'LIAISON',
  Warehouse = 'WAREHOUSE',
}

export enum PaymentTerm {
  CAD = 'CAD', // Cash Against Documents
  LC = 'LC', // Letter of Credit
  TT = 'TT', // Telegraphic Transfer (advance)
}

export enum TransportMode {
  Sea = 'Sea',
  Air = 'Air',
  Road = 'Road',
}

export enum ContainerType {
  FT20 = '20FT',
  FT40 = '40FT',
  FT40HC = '40HC',
}

/** Order stages (docs/scm/status-machines.md §1). */
export enum OrderStage {
  Draft = 'Draft',
  PendingMgmtApproval = 'Pending Management Approval',
  Approved = 'Approved',
  FxRequested = 'FX Requested',
  MarginRequested = 'Margin Requested',
  FxApproved = 'FX Approved',
  FxRegisteredEsw = 'FX Registered on ESW',
  InsuranceRequested = 'Insurance Requested',
  InsuranceApproved = 'Insurance Approved',
  PermitRequested = 'Permit Requested',
  PermitApproved = 'Permit Approved',
  CadPermitSent = 'Permit Sent to Supplier',
  LcDraftWithBeneficiary = 'Draft LC with Beneficiary',
  LcCorrections = 'LC Corrections',
  FinalLcIssued = 'Final LC Issued',
  LcSent = 'LC Sent',
  TtApproved = 'TT Approved',
  BankTtRequested = 'Bank TT Requested',
  TtPaymentConfirmed = 'TT Payment Confirmed',
  AwaitingShipment = 'Awaiting Shipment',
  PartiallyShipped = 'Partially Shipped',
  FullyShipped = 'Fully Shipped',
  BalanceCancellationRequested = 'Balance Cancellation Requested',
  Closed = 'Closed',
  Cancelled = 'Cancelled',
}

/** Shipment stages (docs/scm/status-machines.md §2). */
export enum ShipmentStatus {
  AwaitingDraftDocs = 'Awaiting Draft Docs',
  DraftDocsUnderReview = 'Draft Docs Under Review',
  AmendmentRequested = 'Amendment Requested',
  DocsFinalized = 'Docs Finalized',
  OriginalsInTransit = 'Originals in Transit (DHL)',
  OriginalsAtBank = 'Originals at Bank',
  VerificationPending = 'Verification Pending',
  RevisionRequested = 'Revision Requested',
  VerificationApproved = 'Verification Approved',
  SettlementDecisionPending = 'Settlement Decision Pending',
  Settled = 'Settled',
  FreightInvoiceRequested = 'Freight Invoice Requested',
  FreightSettled = 'Freight Settled',
  ContainerDepositPaid = 'Container Deposit Paid',
  ReleasedByEsl = 'Released by ESL',
  HandedToTransitor = 'Handed to Transitor',
  TaxQuoted = 'Tax Quoted',
  TaxPaid = 'Tax Paid',
  InCustoms = 'In Customs',
  AwaitingRemovalInstruction = 'Awaiting Removal Instruction',
  RemovalScheduled = 'Removal Scheduled',
  DeliveredToWarehouse = 'Delivered to Warehouse',
  Received = 'Received (GRN)',
  FinanceCloseOut = 'Finance Close-out',
  DepositRefundPending = 'Deposit Refund Pending',
  Closed = 'Closed',
}

export enum DocumentType {
  CommercialInvoice = 'CI',
  PackingList = 'PL',
  CertificateOfOrigin = 'COO',
  BillOfLading = 'BL',
  AirWaybill = 'AWB',
  TruckWaybill = 'TWB',
  COC = 'COC',
  Permit = 'PERMIT',
  Insurance = 'INSURANCE',
  FreightInvoice = 'FREIGHT_INVOICE',
  SettlementAdvice = 'SETTLEMENT_ADVICE',
  DepositCpo = 'DEPOSIT_CPO',
  TaxCpo = 'TAX_CPO',
  ReleaseAgreement = 'RELEASE_AGREEMENT',
  DeliveryNote = 'DELIVERY_NOTE',
  PartialShipmentLetter = 'PARTIAL_LETTER',
  MarginLetter = 'MARGIN_LETTER',
  FxRequestForm = 'FX_REQUEST_FORM',
}

export enum DocumentState {
  NotAttached = 'not_attached',
  Draft = 'draft',
  Final = 'final',
  Verified = 'verified',
}

export enum DiscrepancySeverity {
  Info = 'info',
  Warn = 'warn',
  Fail = 'fail',
}

export enum DiscrepancyStatus {
  Open = 'open',
  RevisionRequested = 'revision_requested',
  Resolved = 'resolved',
  AcceptedWithReason = 'accepted_with_reason',
}

export enum StockMovementType {
  Receipt = 'Receipt',
  Transfer = 'Transfer',
  Adjustment = 'Adjustment',
  Reservation = 'Reservation', // read-only, from E-commerce
  Release = 'Release', // read-only, from E-commerce
}

export enum SyncStatus {
  Success = 'success',
  Failure = 'failure',
  Retry = 'retry',
  Pending = 'pending',
}

export enum FxAllocationState {
  Active = 'active',
  ExpiringSoon = 'expiring_soon',
  Expired = 'expired',
}
