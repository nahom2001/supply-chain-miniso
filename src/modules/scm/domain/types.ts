import type {
  ContainerType,
  DiscrepancySeverity,
  DiscrepancyStatus,
  DocumentState,
  DocumentType,
  OrderStage,
  PaymentTerm,
  ShipmentStatus,
  StockMovementType,
  SyncStatus,
  TransportMode,
} from './enums';

export type ID = string;
export type ISODate = string; // YYYY-MM-DD

// ---------------------------------------------------------------------------
// Master data
// ---------------------------------------------------------------------------

export interface Supplier {
  id: ID;
  name: string;
  address: string;
  city: string;
  country: string;
  contact: string;
}

export interface Product {
  id: ID;
  sku: string;
  description: string;
  brand: string;
  hsCode: string;
  category: string;
  /** Derived at seed time from SCM_CONFIG.COC_CATEGORIES; per-product override. */
  cocRequired: boolean;
}

export interface Bank {
  id: ID;
  name: string;
  branch: string;
  /** How this bank wants the freight settlement request (SOP §3.2). */
  settlementFormType: 'letter' | 'form';
}

export interface Party {
  id: ID;
  name: string;
  branch?: string;
  contact?: string;
}

// ---------------------------------------------------------------------------
// Proforma
// ---------------------------------------------------------------------------

export interface ProformaLine {
  id: ID;
  lineNo: number;
  productId: ID;
  hsCode: string;
  description: string;
  qty: number;
  unitPriceUSD: number;
}

export interface Proforma {
  proformaNo: string;
  proformaDate: ISODate;
  validUntil?: ISODate;
  incoterm: string; // e.g. FCA
  transportMode: TransportMode;
  originCountry: string;
  loadingPlace: string;
  dischargePlace: string;
  latestShipmentDate?: ISODate;
  lines: ProformaLine[];
}

export interface ManagementApproval {
  approvedBy: string;
  date: ISODate;
  comment?: string;
}

// ---------------------------------------------------------------------------
// Bank & FX
// ---------------------------------------------------------------------------

export interface MarginRequest {
  needed: boolean;
  letterRef?: string;
  supplierName?: string;
  invoiceValueUSD?: number;
  status?: 'requested' | 'approved' | 'rejected';
}

export interface FxAllocation {
  id: ID;
  orderId: ID;
  bankId: ID;
  requestRef: string;
  requestDate: ISODate;
  margin?: MarginRequest;
  approval?: {
    ref: string; // e.g. WGB/26/6857/FC1
    date: ISODate; // 15-day window starts here (GAP-14, resolved)
  };
  eswRegistration?: {
    ref: string;
    date: ISODate;
    attachedDocs: DocumentType[];
  };
  cancellation?: {
    requested: boolean;
    reason?: string;
    supplierConfirmationRef?: string;
    creditedBackETB?: number; // CAD
    returnedToAccount?: boolean; // TT
  };
}

// ---------------------------------------------------------------------------
// Insurance
// ---------------------------------------------------------------------------

export interface InsurancePolicy {
  id: ID;
  orderId: ID;
  insurerId: ID;
  requestRef: string;
  requestDate: ISODate;
  policyNo: string;
  policyDate: ISODate;
  coveredLineIds: ID[];
  rateETBPerUSD: number; // 4 dp
  etbEquivalent: number;
  contingencyPct: number; // e.g. 10 (%)
  premiumETB: number;
  premiumReceipt?: { no: string; paidDate: ISODate; billNo?: string };
  partialShipmentLetters: {
    shipmentId: ID;
    requestDate: ISODate;
    policyNo: string;
    commercialInvoiceRef: string;
    issuedDate?: ISODate;
  }[];
}

// ---------------------------------------------------------------------------
// Bank permit & LC
// ---------------------------------------------------------------------------

export interface BankPermit {
  id: ID;
  orderId: ID;
  permitNo: string;
  appNo: string;
  approvalNo: string;
  authorizedDate: ISODate;
  validUntil: ISODate;
  paymentMethod: PaymentTerm;
  poRef?: { no: string; date: ISODate; validUntil?: ISODate };
  coveredLineIds: ID[];
  amounts: {
    fcyUSD: number;
    etbEquivalentHeader: number;
    etbLineTotal: number;
    freightUSD: number;
    insuranceUSD: number;
  };
  sentToSupplier?: { date: ISODate; confirmedBy?: string };
}

export interface LetterOfCredit {
  id: ID;
  orderId: ID;
  draftRef?: string;
  draftDate?: ISODate;
  beneficiaryReview?: { received: boolean; comments: string[] };
  corrections?: { madeOnCopy: boolean; sentDate?: ISODate };
  finalRef?: string;
  finalDate?: ISODate;
  sentToBeneficiaryDate?: ISODate;
  originalReceiptConfirmed?: boolean;
  validityMonths: number; // default 3
  issuedDate?: ISODate;
  followUpLog: { dueDate: ISODate; checked: boolean; checkedBy?: string }[];
}

// ---------------------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------------------

export interface ShipmentLine {
  id: ID;
  proformaLineId: ID;
  qty: number;
  unitPriceUSD: number;
}

export interface Container {
  id: ID;
  type: ContainerType;
  containerNo: string;
  sealNo?: string;
  cartons: number;
  netKg: number;
  grossKg: number;
  cbm: number;
}

export interface DocumentValues {
  supplier?: string;
  consignee?: string;
  notifyParty?: string;
  proformaRef?: string;
  poRef?: string;
  invoiceNo?: string;
  modelDescription?: string;
  qty?: number;
  cartonsTotalFigure?: number;
  cartonsTotalInWords?: string;
  unitPriceUSD?: number;
  amountUSD?: number;
  hsCode?: string;
  countryOfOrigin?: string;
  incoterm?: string;
  paymentTerm?: PaymentTerm | string;
  loadingPlace?: string;
  dischargePlace?: string;
  transportMode?: string;
  netKg?: number;
  grossKg?: number;
  cbm?: number;
  containers?: { containerNo: string; sealNo?: string; cartons: number }[];
  issueDate?: ISODate;
  documentNo?: string;
  bankName?: string;
  insurancePolicyNo?: string;
}

export interface DocumentRecord {
  id: ID;
  shipmentId?: ID;
  orderId?: ID;
  type: DocumentType;
  refNo: string;
  date: ISODate;
  state: DocumentState;
  fileChip: { name: string; sizeKb: number };
  values?: DocumentValues;
}

export interface Discrepancy {
  id: ID;
  shipmentId: ID;
  code: string;
  field: string;
  expected: string;
  actual: string;
  severity: DiscrepancySeverity;
  status: DiscrepancyStatus;
  reason?: string;
  revisionRequest?: { date: ISODate; items: string[]; supplierResponse?: string };
}

export interface Shipment {
  id: ID;
  orderId: ID;
  invoiceNo: string; // own number, e.g. NLKM061026B
  asPerProformaNo: string;
  status: ShipmentStatus;
  lines: ShipmentLine[];
  containers: Container[];
  dhlTrackingNo?: string;
  originalsAtBank?: { confirmed: boolean; date?: ISODate };
  docs: DocumentRecord[];
  discrepancies: Discrepancy[];
  settlement: {
    decided: boolean;
    decidedBy?: string;
    settled: boolean;
    permitHandoverRef?: string;
    originalsCollected?: boolean;
  };
  dates: { loaded?: ISODate; etaPort?: ISODate; arrived?: ISODate };
  skipFreightReason?: string; // GAP-3
}

// ---------------------------------------------------------------------------
// Customs, freight, close-out
// ---------------------------------------------------------------------------

export interface CustomsClearance {
  id: ID;
  orderId: ID;
  shipmentId?: ID;
  freight?: { invoiceRef: string; invoiceDate: ISODate; settlementAdviceRef?: string };
  deposit?: { cpoRef: string; containerCount: { '20FT': number; '40FT': number; '40HC': number }; receiptRef?: string };
  release?: { formsPrinted: number; settlementReceipt?: string; stampedAgreement?: boolean };
  transitorId?: ID;
  handover?: {
    items: { docType: DocumentType; label: string; present: boolean }[];
    recipientSignedCopy: boolean;
  };
  tax?: { quoteAmountETB: number; quoteDate: ISODate; cpoRef?: string; deliveredDate?: ISODate; paidDate?: ISODate };
  dailyUpdates: { date: ISODate; note: string }[];
  removal?: {
    decidedBy?: string;
    date?: ISODate;
    warehouseId?: ID;
    warehousePayment?: { bank: 'Commercial Bank' | 'United Bank'; ref: string; date: ISODate };
  };
  coc?: { lineIds: ID[]; cocDocRef?: string; importReleasePermitRef?: string };
  deliveryNote?: { signedBy: string; date: ISODate };
}

export interface CloseOut {
  id: ID;
  orderId: ID;
  financeSignOff?: { signedBy: string; date: ISODate };
  nbRegistration?: { declarationRef: string; commercialInvoiceRef: string; date: ISODate };
  transitorCosts?: { declaration: number; removal: number; other: number };
  eslInterchange?: {
    inRefs: string[];
    depositCashSalesOriginal: boolean;
    blOriginal: boolean;
    sentDate?: ISODate;
    printout?: { received: boolean; depositETB: number; demurrageETB: number; refundETB: number };
  };
  monthlyRefundReports: { month: string; collectedBy?: string; date?: ISODate }[];
}

// ---------------------------------------------------------------------------
// Inventory (GAP-9: proposal)
// ---------------------------------------------------------------------------

export interface StockItem {
  id: ID;
  productId: ID;
  warehouseId: ID;
  /** All received units (from GRNs). Never includes in-transit. */
  onHand: number;
  /** Read-only mock from E-commerce platform. Always a subset of onHand. */
  reserved: number;
  /** Subset of onHand: COC hold + damaged hold. Must never exceed onHand. */
  held: number;
  /** Available = max(0, onHand - reserved - held). Always derived, never stored directly. */
  availableOnline: boolean;
  sync: { status: SyncStatus; lastSyncedAt?: ISODate; attempts: number };
}

export interface StockMovement {
  id: ID;
  productId: ID;
  warehouseId: ID;
  type: StockMovementType;
  ref: string;
  qty: number; // signed
  reasonCode?: string;
  approval?: { by: string; date: ISODate };
  date: ISODate;
}

export interface Grn {
  id: ID;
  shipmentId: ID;
  warehouseId: ID;
  lines: { proformaLineId: ID; qty: number; damaged: number; held: boolean; holdReason?: string }[];
  receivedBy: string;
  date: ISODate;
  notes?: string;
}

/** A stock lot created from a GRN receipt. */
export interface StockLot {
  id: ID;
  grnId: ID;
  productId: ID;
  warehouseId: ID;
  qtyReceived: number;
  qtyDamaged: number;
  held: boolean;
  holdReason?: string;
  receivedDate: ISODate;
}

// ---------------------------------------------------------------------------
// Order aggregate & activity
// ---------------------------------------------------------------------------

export interface ImportOrder {
  id: ID;
  reference: string; // display key, e.g. NLKM 280826
  stage: OrderStage;
  paymentTerm: PaymentTerm;
  supplierId: ID;
  bankId: ID;
  transitorId?: ID;
  proforma: Proforma;
  managementApproval?: ManagementApproval;
  fxAllocationId?: ID;
  insurancePolicyId?: ID;
  permitId?: ID;
  lcId?: ID;
  shipmentIds: ID[];
  customsId?: ID;
  closeOutId?: ID;
  createdAt: ISODate;
}

export interface ActivityEntry {
  id: ID;
  entityType: 'order' | 'shipment' | 'insurance' | 'permit' | 'fx' | 'customs' | 'closeout';
  entityId: ID;
  timestamp: string; // ISO datetime
  actorRole: string;
  action: string;
  from?: string;
  to?: string;
  detail?: string;
}

export interface ScmDb {
  version: number;
  /** Mutable demo "today" — controlled by the +1d / +7d / Reset buttons in the header. */
  demoToday: string;
  /** When true, the next E-commerce sync will fail (demo control, then auto-resets). */
  simulateSyncFailure: boolean; // YYYY-MM-DD
  suppliers: Record<ID, Supplier>;
  products: Record<ID, Product>;
  banks: Record<ID, Bank>;
  insurers: Record<ID, Party>;
  transitors: Record<ID, Party>;
  warehouses: Record<ID, Party>;
  shippingLines: Record<ID, Party>;
  orders: Record<ID, ImportOrder>;
  fxAllocations: Record<ID, FxAllocation>;
  insurancePolicies: Record<ID, InsurancePolicy>;
  bankPermits: Record<ID, BankPermit>;
  lettersOfCredit: Record<ID, LetterOfCredit>;
  shipments: Record<ID, Shipment>;
  customs: Record<ID, CustomsClearance>;
  closeOuts: Record<ID, CloseOut>;
  stockItems: Record<ID, StockItem>;
  stockMovements: Record<ID, StockMovement>;
  grns: Record<ID, Grn>;
  stockLots: Record<ID, StockLot>;
  activityLog: ActivityEntry[];
}
