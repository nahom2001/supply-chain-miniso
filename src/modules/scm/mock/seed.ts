import {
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
} from '../domain/enums';
import type {
  ActivityEntry,
  BankPermit,
  CloseOut,
  CustomsClearance,
  Discrepancy,
  DocumentRecord,
  FxAllocation,
  ImportOrder,
  InsurancePolicy,
  LetterOfCredit,
  ScmDb,
  Shipment,
} from '../domain/types';

/**
 * Real sample shipment (NLKM 280826) + 6 clearly fake orders.
 *
 * REAL DATA (O-001 only):
 *   Supplier: NEXT LLC, Bank: Wegagen Bank, Insurer: Global Insurance Company S.C.
 *   These names come from the actual source documents in docs/scm/source/.
 *   TINs, license numbers, account numbers and IBANs are OMITTED (replaced with placeholders).
 *
 * MOCK DATA (O-002..O-007):
 *   Apex Trading FZE, Keen Home Appliances Ltd, CBE, United Bank — invented for demo variety.
 *   All figures, references and dates are fictional.
 */

let n = 0;
const uid = (prefix: string): string => `${prefix}-${(++n).toString().padStart(3, '0')}`;

const iso = (d: string): string => d; // YYYY-MM-DD

// ---------------------------------------------------------------------------
// Master data
// ---------------------------------------------------------------------------

const masters: Pick<
  ScmDb,
  'suppliers' | 'products' | 'banks' | 'insurers' | 'transitors' | 'warehouses' | 'shippingLines'
> = {
  suppliers: {
    'S-NEXT': {
      id: 'S-NEXT',
      name: 'NEXT LLC',
      address: 'Office 10, Level 1, Sharjah Media City',
      city: 'Sharjah',
      country: 'United Arab Emirates',
      contact: '[placeholder] supplier contact',
    },
    'S-APEX': {
      id: 'S-APEX',
      name: 'Apex Trading FZE',
      address: 'Block C, Junk Free Zone',
      city: 'Dubai',
      country: 'United Arab Emirates',
      contact: '[placeholder] supplier contact',
    },
    'S-KEEN': {
      id: 'S-KEEN',
      name: 'Keen Home Appliances Ltd',
      address: 'Unit 12, Gaoxin District',
      city: 'Ningbo',
      country: 'China',
      contact: '[placeholder] supplier contact',
    },
  },
  products: {
    'P-510SBS': { id: 'P-510SBS', sku: 'REF-510SBS', description: '510L SBS no-frost refrigerator (Midea)', brand: 'Midea', hsCode: '84182190', category: 'Refrigerator', cocRequired: true },
    'P-424FD': { id: 'P-424FD', sku: 'REF-424FD', description: '424L four-door refrigerator (Midea)', brand: 'Midea', hsCode: '84182190', category: 'Refrigerator', cocRequired: true },
    'P-700SBS-A': { id: 'P-700SBS-A', sku: 'REF-700SBS-A', description: '700L side-by-side no-frost refrigerator', brand: 'Midea', hsCode: '84182190', category: 'Refrigerator', cocRequired: true },
    'P-700SBS-B': { id: 'P-700SBS-B', sku: 'REF-700SBS-B', description: '700L side-by-side no-frost refrigerator (2nd variant)', brand: 'Midea', hsCode: '84182190', category: 'Refrigerator', cocRequired: true },
    'P-WM-BLDC': { id: 'P-WM-BLDC', sku: 'WM-BLDC-INV', description: 'Washing machine BLDC inverter / Lunar Dial / Auto', brand: 'Midea', hsCode: '84502020', category: 'Washing Machine', cocRequired: false },
    'P-WM-16KG': { id: 'P-WM-16KG', sku: 'WM-MA512W160T', description: 'Washing machine MA512W160/T 16 kg (metal body / pump / soft-close glass)', brand: 'Midea', hsCode: '84502020', category: 'Washing Machine', cocRequired: false },
    'P-AC-A': { id: 'P-AC-A', sku: 'AC-INV-A', description: 'Air conditioner, inverter (20 units variant)', brand: 'Midea', hsCode: '84151000', category: 'Air Conditioner', cocRequired: false },
    'P-AC-B': { id: 'P-AC-B', sku: 'AC-INV-B', description: 'Air conditioner, inverter (40 units variant)', brand: 'Midea', hsCode: '84151000', category: 'Air Conditioner', cocRequired: false },
  },
  banks: {
    'B-WEGA': { id: 'B-WEGA', name: 'Wegagen Bank', branch: 'Head office branch', settlementFormType: 'letter' },
    'B-CBE': { id: 'B-CBE', name: 'Commercial Bank of Ethiopia', branch: 'Addis Ababa main', settlementFormType: 'form' },
    'B-UB': { id: 'B-UB', name: 'United Bank', branch: 'Bole branch', settlementFormType: 'form' },
  },
  insurers: {
    'I-GLOBAL': { id: 'I-GLOBAL', name: 'Global Insurance Company S.C.', branch: 'Central Addis branch' },
  },
  transitors: {
    'T-COMET': { id: 'T-COMET', name: 'Comet Dry Port Customs Transitor', contact: '[placeholder]' },
    'T-ADDIS': { id: 'T-ADDIS', name: 'Addis Clearing Agent PLC', contact: '[placeholder]' },
  },
  warehouses: {
    'W-MODJO': { id: 'W-MODJO', name: 'Modjo / Comet Dry Port warehouse' },
    'W-KALITI': { id: 'W-KALITI', name: 'Kality central warehouse' },
  },
  shippingLines: {
    'L-ESL': { id: 'L-ESL', name: 'Ethiopian Shipping Lines (ESL)' },
  },
};

// ---------------------------------------------------------------------------
// Sample order O-001: proforma NLKM 280826
// ---------------------------------------------------------------------------

const LINE: ImportOrder['proforma']['lines'] = [
  { id: 'L-1', lineNo: 1, productId: 'P-510SBS', hsCode: '84182190', description: '510L SBS no-frost refrigerator (Midea)', qty: 96, unitPriceUSD: 200.0 },
  { id: 'L-2', lineNo: 2, productId: 'P-424FD', hsCode: '84182190', description: '424L four-door refrigerator (Midea)', qty: 110, unitPriceUSD: 220.0 },
  { id: 'L-3', lineNo: 3, productId: 'P-700SBS-A', hsCode: '84182190', description: '700L side-by-side no-frost refrigerator', qty: 48, unitPriceUSD: 402.81 },
  { id: 'L-4', lineNo: 4, productId: 'P-700SBS-B', hsCode: '84182190', description: '700L side-by-side no-frost refrigerator (2nd variant)', qty: 48, unitPriceUSD: 508.81 },
  { id: 'L-5', lineNo: 5, productId: 'P-WM-BLDC', hsCode: '84502020', description: 'Washing machine BLDC inverter / Lunar Dial / Auto', qty: 306, unitPriceUSD: 251.46 },
  { id: 'L-6', lineNo: 6, productId: 'P-WM-16KG', hsCode: '84502020', description: 'Washing machine MA512W160/T 16 kg (metal body / pump / soft-close glass)', qty: 432, unitPriceUSD: 91.81 },
  { id: 'L-7', lineNo: 7, productId: 'P-AC-A', hsCode: '84151000', description: 'Air conditioner, inverter (20 units variant)', qty: 20, unitPriceUSD: 221.485 },
  { id: 'L-8', lineNo: 8, productId: 'P-AC-B', hsCode: '84151000', description: 'Air conditioner, inverter (40 units variant)', qty: 40, unitPriceUSD: 678.915 },
];

const sampleFx: FxAllocation = {
  id: 'FX-001',
  orderId: 'O-001',
  bankId: 'B-WEGA',
  requestRef: 'WGB/26/6857/FC1-REQ',
  requestDate: iso('2026-09-01'),
  margin: { needed: false },
  approval: { ref: 'WGB/26/6857/FC1', date: iso('2026-09-10') },
  eswRegistration: { ref: '[ESW-TIN]/26/621', date: iso('2026-09-11'), attachedDocs: [DocumentType.FxRequestForm, DocumentType.PackingList] },
};

const sampleInsurance: InsurancePolicy = {
  id: 'INS-001',
  orderId: 'O-001',
  insurerId: 'I-GLOBAL',
  requestRef: 'GISC/26/1496-MCREQ',
  requestDate: iso('2026-09-02'),
  policyNo: 'GISC/26/1496',
  policyDate: iso('2026-09-28'),
  coveredLineIds: LINE.map((l) => l.id),
  rateETBPerUSD: 162.4887,
  etbEquivalent: 38_242_160.76,
  contingencyPct: 10,
  premiumETB: 42_071.37,
  premiumReceipt: { no: '126D5D6CE772-0000636740', paidDate: iso('2026-09-28'), billNo: 'GISC2609660931' },
  partialShipmentLetters: [
    {
      shipmentId: 'SH-001',
      requestDate: iso('2026-10-12'),
      policyNo: 'GISC/26/1496',
      commercialInvoiceRef: 'NLKM061026B',
    },
  ],
};

const samplePermit: BankPermit = {
  id: 'PER-001',
  orderId: 'O-001',
  permitNo: 'WGBCPU01030122026',
  appNo: 'WGB/26/7043',
  approvalNo: 'WGB/26/6857/FC1',
  authorizedDate: iso('2026-10-14'),
  validUntil: iso('2027-02-11'),
  paymentMethod: PaymentTerm.CAD,
  poRef: { no: 'WGB/002/PO-00275/26', date: iso('2026-10-06'), validUntil: iso('2027-01-04') },
  coveredLineIds: ['L-6'],
  amounts: { fcyUSD: 39_661.92, etbEquivalentHeader: 6_443_729.36, etbLineTotal: 6_444_613.82, freightUSD: 0, insuranceUSD: 0 },
  sentToSupplier: { date: iso('2026-10-15'), confirmedBy: 'Ops via email' },
};

const shipmentDocs: DocumentRecord[] = [
  {
    id: 'D-CI-1', shipmentId: 'SH-001', type: DocumentType.CommercialInvoice,
    refNo: 'NLKM061026B', date: iso('2026-10-06'), state: DocumentState.Final,
    fileChip: { name: 'ci.pdf', sizeKb: 214 },
    values: {
      supplier: 'NEXT L.L.C',
      consignee: 'KIDANEMARIAM GEBREYESUS WOLDEKIDAN (K.MIKEDEM GENERAL IMPORT AND EXPORT ENTERPRISE)',
      proformaRef: 'NLKM 280826 DATED 28/08/2026',
      poRef: 'WGB/002/PO-00275/26',
      invoiceNo: 'NLKM061026B',
      modelDescription: 'MA512W160/T Metal body/Pump/Soft close glass cover/Turbo/Drum Clean/Self fill wash+spin/Water reuse/Water shield',
      qty: 432, unitPriceUSD: 91.81, amountUSD: 39_661.92,
      hsCode: '84502020', countryOfOrigin: 'CHINA', incoterm: 'FCA', paymentTerm: PaymentTerm.CAD,
      loadingPlace: 'Djibouti', dischargePlace: 'Modjo/Comet dry port', transportMode: 'Road',
      bankName: 'Emirates NBD Bank (Dubai)',
    },
  },
  {
    id: 'D-PL-1', shipmentId: 'SH-001', type: DocumentType.PackingList,
    refNo: 'NLKM061026B', date: iso('2026-10-06'), state: DocumentState.Final,
    fileChip: { name: 'pl.pdf', sizeKb: 198 },
    values: {
      supplier: 'NEXT L.L.C',
      consignee: 'KIDANEMARIAM GEBREYESUS WOLDEKIDAN (K.MIKEDEM GENERAL IMPORT AND EXPORT ENTERPRISE)',
      poRef: 'WGB/002/PO-00275/26',
      modelDescription: 'MA512W160/T ... (as per proforma NLKM 280826)',
      qty: 432, cartonsTotalFigure: 432, cartonsTotalInWords: 'THREE HUNDRED TWENTY THREE',
      hsCode: '84502020', countryOfOrigin: 'CHINA',
      loadingPlace: 'Djibouti', dischargePlace: 'Modjo/Comet dry port',
      netKg: 20_131.2, grossKg: 22_572.0, cbm: 220.04,
      containers: [
        { containerNo: 'PCIU9190468', cartons: 108 },
        { containerNo: 'GCXU5178148', cartons: 108 },
        { containerNo: 'FFAU5147810', cartons: 108 },
        { containerNo: 'PCIU9608183', cartons: 108 },
      ],
    },
  },
  {
    id: 'D-COO-1', shipmentId: 'SH-001', type: DocumentType.CertificateOfOrigin,
    refNo: '261006126', date: iso('2026-10-07'), state: DocumentState.Final,
    fileChip: { name: 'coo.pdf', sizeKb: 176 },
    values: {
      supplier: 'NEXT LLC (Office 10, Level 1, Sharjah Media City)',
      consignee: 'KIDANEMARIAM GEBREYESUS WOLDEKIDAN (K.MIKEDEM ... ENTERPRISE), ADDIS ABABA, ETHIOPIA',
      poRef: 'WGB/002/PO-00275/26',
      invoiceNo: 'NLKM061026B',
      countryOfOrigin: 'CHINA', transportMode: 'ROAD',
      dischargePlace: 'MODJO/COMET DRYPORT, ETHIOPIA',
    },
  },
  {
    id: 'D-TWB-1', shipmentId: 'SH-001', type: DocumentType.TruckWaybill,
    refNo: 'TR0026/06/10/26B', date: iso('2026-10-06'), state: DocumentState.Final,
    fileChip: { name: 'twb.pdf', sizeKb: 205 },
    values: {
      supplier: 'TRANSCEND GENERAL TRADING FZE on behalf of NEXT L.L.C',
      consignee: 'TO THE ORDER OF WEGAGEN BANK S.C., ADDIS ABABA, ETHIOPIA',
      notifyParty: 'KIDANEMARIAM GEBREYESUS WOLDEKIDAN (K.MIKEDEM ... ENTERPRISE)',
      poRef: 'WGB/002/PO-00275/26',
      modelDescription: 'MA512W160/T ... 84502020',
      qty: 432, cartonsTotalFigure: 432, cartonsTotalInWords: 'THREE HUNDRED TWENTY THREE',
      hsCode: '84502020',
      netKg: 20_131.2, grossKg: 22_572.0, cbm: 220.04,
      loadingPlace: 'DJIBOUTI PORT', dischargePlace: 'MODJO / COMET DRY PORT',
      transportMode: 'BY TRUCK',
      containers: [
        { containerNo: 'PCIU9190468', sealNo: 'CX0927252', cartons: 108 },
        { containerNo: 'GCXU5178148', sealNo: 'CX0927253', cartons: 108 },
        { containerNo: 'FFAU5147810', sealNo: 'CX0927255', cartons: 108 },
        { containerNo: 'PCIU9608183', sealNo: 'CX0927254', cartons: 108 },
      ],
    },
  },
];

const sampleShipment: Shipment = {
  id: 'SH-001',
  orderId: 'O-001',
  invoiceNo: 'NLKM061026B',
  asPerProformaNo: 'NLKM 280826',
  status: ShipmentStatus.VerificationPending,
  lines: [{ id: 'SL-1', proformaLineId: 'L-6', qty: 432, unitPriceUSD: 91.81 }],
  containers: [
    { id: 'C-1', type: ContainerType.FT40HC, containerNo: 'PCIU9190468', sealNo: 'CX0927252', cartons: 108, netKg: 5_032.8, grossKg: 5_643.0, cbm: 55.01 },
    { id: 'C-2', type: ContainerType.FT40HC, containerNo: 'GCXU5178148', sealNo: 'CX0927253', cartons: 108, netKg: 5_032.8, grossKg: 5_643.0, cbm: 55.01 },
    { id: 'C-3', type: ContainerType.FT40HC, containerNo: 'FFAU5147810', sealNo: 'CX0927255', cartons: 108, netKg: 5_032.8, grossKg: 5_643.0, cbm: 55.01 },
    { id: 'C-4', type: ContainerType.FT40HC, containerNo: 'PCIU9608183', sealNo: 'CX0927254', cartons: 108, netKg: 5_032.8, grossKg: 5_643.0, cbm: 55.01 },
  ],
  dhlTrackingNo: '[DHL-PLACEHOLDER]',
  originalsAtBank: { confirmed: true, date: iso('2026-10-16') },
  docs: shipmentDocs,
  discrepancies: [],
  settlement: { decided: false, settled: false },
  dates: { loaded: iso('2026-10-06'), etaPort: iso('2026-10-24') },
};

// Seeded discrepancies a-d (docs/scm/data-model.md)
const seededDiscrepancies: Discrepancy[] = [
  {
    id: 'X-A', shipmentId: 'SH-001', code: 'PERMIT_ETB_MISMATCH', field: 'Bank permit ETB equivalent',
    expected: 'Line-level ETB 6,444,613.82', actual: 'Header ETB 6,443,729.36 (diff 884.46)',
    severity: DiscrepancySeverity.Warn, status: DiscrepancyStatus.Open,
    reason: 'Permit header vs line-level ETB differ; implies a rate slightly different from 162.4887. No auto-conversion (GAP-8).',
  },
  {
    id: 'X-B', shipmentId: 'SH-001', code: 'PERMIT_ITEM_COUNT', field: 'Permit "Total Count of Items"',
    expected: '1 commodity line listed', actual: '8',
    severity: DiscrepancySeverity.Warn, status: DiscrepancyStatus.Open,
    reason: 'Permit is line-scoped (line 6 only, USD 39,661.92); header item count disagrees.',
  },
  {
    id: 'X-C', shipmentId: 'SH-001', code: 'INSURANCE_SCOPE_PARTIAL', field: 'Insurance coverage scope',
    expected: 'Shipment 1 carries line 6 only', actual: 'Policy GISC/26/1496 covers all 8 lines',
    severity: DiscrepancySeverity.Warn, status: DiscrepancyStatus.Open,
    reason: 'Partial shipment letter required (SOP §2.6); requested 12/10/2026, awaiting issuance.',
  },
  {
    id: 'X-D', shipmentId: 'SH-001', code: 'CARTONS_IN_WORDS', field: 'Packing list & truck waybill totals in words',
    expected: '432 (figure, rows, invoice)', actual: '"THREE HUNDRED TWENTY THREE" in words',
    severity: DiscrepancySeverity.Warn, status: DiscrepancyStatus.Open,
    reason: 'Words/figure mismatch on both documents; candidate for a supplier revision request (WF §5).',
  },
];

const sampleOrder: ImportOrder = {
  id: 'O-001',
  reference: 'NLKM 280826',
  stage: OrderStage.PartiallyShipped,
  paymentTerm: PaymentTerm.CAD,
  supplierId: 'S-NEXT',
  bankId: 'B-WEGA',
  transitorId: 'T-COMET',
  proforma: {
    proformaNo: 'NLKM 280826',
    proformaDate: iso('2026-08-28'),
    validUntil: iso('2026-11-30'),
    incoterm: 'FCA',
    transportMode: TransportMode.Road,
    originCountry: 'China',
    loadingPlace: 'Djibouti',
    dischargePlace: 'Modjo / Comet Dry Port',
    latestShipmentDate: iso('2026-11-30'),
    lines: LINE,
  },
  managementApproval: { approvedBy: 'Higher Management', date: iso('2026-08-29') },
  fxAllocationId: 'FX-001',
  insurancePolicyId: 'INS-001',
  permitId: 'PER-001',
  shipmentIds: ['SH-001'],
  createdAt: iso('2026-08-28'),
};

// ---------------------------------------------------------------------------
// Fake orders O-002..O-007
// ---------------------------------------------------------------------------

const mkLine = (id: string, no: number, pid: string, hs: string, desc: string, qty: number, price: number) =>
  ({ id, lineNo: no, productId: pid, hsCode: hs, description: desc, qty, unitPriceUSD: price });

const fakeOrders: ImportOrder[] = [
  {
    // Awaiting FX approval (CAD, Wegagen)
    id: 'O-002', reference: 'ORD-2026-014', stage: OrderStage.FxRequested, paymentTerm: PaymentTerm.CAD,
    supplierId: 'S-APEX', bankId: 'B-WEGA', createdAt: iso('2026-10-10'), shipmentIds: [],
    proforma: {
      proformaNo: 'APX-261010', proformaDate: iso('2026-10-08'), incoterm: 'FCA', transportMode: TransportMode.Road,
      originCountry: 'China', loadingPlace: 'Djibouti', dischargePlace: 'Modjo Dry Port', latestShipmentDate: iso('2027-01-15'),
      lines: [mkLine('FL-2-1', 1, 'P-424FD', '84182190', '424L four-door refrigerator (Midea)', 50, 220)],
    },
    fxAllocationId: 'FX-002',
  },
  {
    // LC order, draft LC under beneficiary review
    id: 'O-003', reference: 'ORD-2026-021', stage: OrderStage.LcDraftWithBeneficiary, paymentTerm: PaymentTerm.LC,
    supplierId: 'S-NEXT', bankId: 'B-CBE', transitorId: 'T-ADDIS', createdAt: iso('2026-09-20'), shipmentIds: [],
    proforma: {
      proformaNo: 'NXT-260915', proformaDate: iso('2026-09-15'), incoterm: 'FOB', transportMode: TransportMode.Sea,
      originCountry: 'China', loadingPlace: 'Shanghai', dischargePlace: 'Djibouti → Modjo', latestShipmentDate: iso('2026-12-20'),
      lines: [mkLine('FL-3-1', 1, 'P-WM-BLDC', '84502020', 'Washing machine BLDC inverter / Lunar Dial / Auto', 100, 251.46)],
    },
    managementApproval: { approvedBy: 'Higher Management', date: iso('2026-09-16') },
    fxAllocationId: 'FX-003', insurancePolicyId: 'INS-003', permitId: 'PER-003', lcId: 'LC-003',
  },
  {
    // TT near the USD 50,000 cap
    id: 'O-004', reference: 'ORD-2026-025', stage: OrderStage.Approved, paymentTerm: PaymentTerm.TT,
    supplierId: 'S-KEEN', bankId: 'B-UB', createdAt: iso('2026-10-14'), shipmentIds: [],
    proforma: {
      proformaNo: 'KEEN-261012', proformaDate: iso('2026-10-12'), incoterm: 'FCA', transportMode: TransportMode.Road,
      originCountry: 'China', loadingPlace: 'Djibouti', dischargePlace: 'Modjo Dry Port', latestShipmentDate: iso('2027-01-10'),
      lines: [
        mkLine('FL-4-1', 1, 'P-WM-16KG', '84502020', 'Washing machine MA512W160/T 16 kg', 500, 91.81),
        mkLine('FL-4-2', 2, 'P-AC-A', '84151000', 'Air conditioner, inverter (20 units variant)', 13, 221.485),
      ],
    },
    managementApproval: { approvedBy: 'Higher Management', date: iso('2026-10-13') },
  },
  {
    // Fully received and closed
    id: 'O-005', reference: 'ORD-2026-008', stage: OrderStage.Closed, paymentTerm: PaymentTerm.CAD,
    supplierId: 'S-NEXT', bankId: 'B-WEGA', transitorId: 'T-COMET', createdAt: iso('2026-06-01'),
    proforma: {
      proformaNo: 'NXT-260528', proformaDate: iso('2026-05-28'), incoterm: 'FCA', transportMode: TransportMode.Road,
      originCountry: 'China', loadingPlace: 'Djibouti', dischargePlace: 'Modjo / Comet Dry Port', latestShipmentDate: iso('2026-08-30'),
      lines: [mkLine('FL-5-1', 1, 'P-WM-BLDC', '84502020', 'Washing machine BLDC inverter / Lunar Dial / Auto', 100, 251.46)],
    },
    managementApproval: { approvedBy: 'Higher Management', date: iso('2026-05-29') },
    fxAllocationId: 'FX-005', insurancePolicyId: 'INS-005', permitId: 'PER-005',
    shipmentIds: ['SH-005'], customsId: 'CUS-005', closeOutId: 'CO-005',
  },
  {
    // Open discrepancy: unit price mismatch on the commercial invoice
    id: 'O-006', reference: 'ORD-2026-017', stage: OrderStage.PartiallyShipped, paymentTerm: PaymentTerm.CAD,
    supplierId: 'S-APEX', bankId: 'B-CBE', transitorId: 'T-ADDIS', createdAt: iso('2026-08-20'),
    proforma: {
      proformaNo: 'APX-260818', proformaDate: iso('2026-08-18'), incoterm: 'FCA', transportMode: TransportMode.Road,
      originCountry: 'China', loadingPlace: 'Djibouti', dischargePlace: 'Modjo Dry Port', latestShipmentDate: iso('2026-12-01'),
      lines: [
        mkLine('FL-6-1', 1, 'P-510SBS', '84182190', '510L SBS no-frost refrigerator (Midea)', 20, 200),
        mkLine('FL-6-2', 2, 'P-AC-A', '84151000', 'Air conditioner, inverter (20 units variant)', 10, 221.485),
      ],
    },
    managementApproval: { approvedBy: 'Higher Management', date: iso('2026-08-19') },
    fxAllocationId: 'FX-006', insurancePolicyId: 'INS-006', permitId: 'PER-006',
    shipmentIds: ['SH-006'],
  },
  {
    // FX approved, ESW registration pending, allocation expires soon (expiring-soon demo)
    id: 'O-007', reference: 'ORD-2026-030', stage: OrderStage.FxApproved, paymentTerm: PaymentTerm.CAD,
    supplierId: 'S-KEEN', bankId: 'B-UB', createdAt: iso('2026-10-01'), shipmentIds: [],
    proforma: {
      proformaNo: 'KEEN-260930', proformaDate: iso('2026-09-30'), incoterm: 'FCA', transportMode: TransportMode.Road,
      originCountry: 'China', loadingPlace: 'Djibouti', dischargePlace: 'Modjo Dry Port', latestShipmentDate: iso('2027-01-20'),
      lines: [mkLine('FL-7-1', 1, 'P-700SBS-A', '84182190', '700L side-by-side no-frost refrigerator', 10, 402.81)],
    },
    managementApproval: { approvedBy: 'Higher Management', date: iso('2026-10-01') },
    fxAllocationId: 'FX-007',
  },
];

const fxs: FxAllocation[] = [
  sampleFx,
  { id: 'FX-002', orderId: 'O-002', bankId: 'B-WEGA', requestRef: 'WGB/26/6901/FC1-REQ', requestDate: iso('2026-10-11'), margin: { needed: false } },
  { id: 'FX-003', orderId: 'O-003', bankId: 'B-CBE', requestRef: 'CBE/26/4412/FC1-REQ', requestDate: iso('2026-09-21'), margin: { needed: true, letterRef: 'MRG-26-009', supplierName: 'NEXT LLC', invoiceValueUSD: 25_146, status: 'approved' }, approval: { ref: 'CBE/26/4412/FC1', date: iso('2026-10-04') }, eswRegistration: { ref: 'CBE-ESW-26-778', date: iso('2026-10-06'), attachedDocs: [DocumentType.FxRequestForm] } },
  { id: 'FX-005', orderId: 'O-005', bankId: 'B-WEGA', requestRef: 'WGB/26/5102/FC1-REQ', requestDate: iso('2026-06-02'), margin: { needed: false }, approval: { ref: 'WGB/26/5102/FC1', date: iso('2026-06-10') }, eswRegistration: { ref: 'WGB-ESW-26-401', date: iso('2026-06-11'), attachedDocs: [DocumentType.FxRequestForm] } },
  { id: 'FX-006', orderId: 'O-006', bankId: 'B-CBE', requestRef: 'CBE/26/4207/FC1-REQ', requestDate: iso('2026-08-21'), margin: { needed: false }, approval: { ref: 'CBE/26/4207/FC1', date: iso('2026-09-02') }, eswRegistration: { ref: 'CBE-ESW-26-702', date: iso('2026-09-03'), attachedDocs: [DocumentType.FxRequestForm] } },
  { id: 'FX-007', orderId: 'O-007', bankId: 'B-UB', requestRef: 'UB/26/0987/FC1-REQ', requestDate: iso('2026-10-02'), margin: { needed: false }, approval: { ref: 'UB/26/0987/FC1', date: iso('2026-10-05') } },
];

const insurances: InsurancePolicy[] = [
  sampleInsurance,
  { id: 'INS-003', orderId: 'O-003', insurerId: 'I-GLOBAL', requestRef: 'GISC/26/1502-MCREQ', requestDate: iso('2026-09-22'), policyNo: 'GISC/26/1502', policyDate: iso('2026-10-08'), coveredLineIds: ['FL-3-1'], rateETBPerUSD: 162.4887, etbEquivalent: 4_085_999.13, contingencyPct: 10, premiumETB: 4_086.53, premiumReceipt: { no: '126D5D6CE772-0000640155', paidDate: iso('2026-10-08') }, partialShipmentLetters: [] },
  { id: 'INS-005', orderId: 'O-005', insurerId: 'I-GLOBAL', requestRef: 'GISC/26/1421-MCREQ', requestDate: iso('2026-06-03'), policyNo: 'GISC/26/1421', policyDate: iso('2026-06-15'), coveredLineIds: ['FL-5-1'], rateETBPerUSD: 157.4210, etbEquivalent: 3_963_261.5, contingencyPct: 10, premiumETB: 3_963.79, premiumReceipt: { no: '126D5D6CE772-0000602320', paidDate: iso('2026-06-15') }, partialShipmentLetters: [] },
  { id: 'INS-006', orderId: 'O-006', insurerId: 'I-GLOBAL', requestRef: 'GISC/26/1455-MCREQ', requestDate: iso('2026-08-22'), policyNo: 'GISC/26/1455', policyDate: iso('2026-09-04'), coveredLineIds: ['FL-6-1', 'FL-6-2'], rateETBPerUSD: 162.4887, etbEquivalent: 1_024_578.06, contingencyPct: 10, premiumETB: 1_024.84, premiumReceipt: { no: '126D5D6CE772-0000622281', paidDate: iso('2026-09-04') }, partialShipmentLetters: [] },
];

const permits: BankPermit[] = [
  samplePermit,
  { id: 'PER-003', orderId: 'O-003', permitNo: 'CBECPU1510202601', appNo: 'CBE/26/4412', approvalNo: 'CBE/26/4412/FC1', authorizedDate: iso('2026-10-12'), validUntil: iso('2027-01-12'), paymentMethod: PaymentTerm.LC, poRef: { no: 'CBE/003/PO-00112/26', date: iso('2026-10-10') }, coveredLineIds: ['FL-3-1'], amounts: { fcyUSD: 25_146, etbEquivalentHeader: 4_085_999.13, etbLineTotal: 4_085_999.13, freightUSD: 0, insuranceUSD: 0 } },
  { id: 'PER-005', orderId: 'O-005', permitNo: 'WGBCPU0406202602', appNo: 'WGB/26/5102', approvalNo: 'WGB/26/5102/FC1', authorizedDate: iso('2026-06-20'), validUntil: iso('2026-09-20'), paymentMethod: PaymentTerm.CAD, poRef: { no: 'WGB/002/PO-00211/26', date: iso('2026-06-18') }, coveredLineIds: ['FL-5-1'], amounts: { fcyUSD: 25_146, etbEquivalentHeader: 3_963_261.5, etbLineTotal: 3_963_261.5, freightUSD: 0, insuranceUSD: 0 }, sentToSupplier: { date: iso('2026-06-21') } },
  { id: 'PER-006', orderId: 'O-006', permitNo: 'CBECPU2009202603', appNo: 'CBE/26/4207', approvalNo: 'CBE/26/4207/FC1', authorizedDate: iso('2026-09-10'), validUntil: iso('2026-12-10'), paymentMethod: PaymentTerm.CAD, poRef: { no: 'CBE/003/PO-00119/26', date: iso('2026-09-08') }, coveredLineIds: ['FL-6-1', 'FL-6-2'], amounts: { fcyUSD: 6_214.85, etbEquivalentHeader: 1_009_834.66, etbLineTotal: 1_009_834.66, freightUSD: 0, insuranceUSD: 0 }, sentToSupplier: { date: iso('2026-09-11') } },
];

const lcs: LetterOfCredit[] = [
  {
    id: 'LC-003', orderId: 'O-003', draftRef: 'CBE-LC-DRAFT-26-118', draftDate: iso('2026-10-15'),
    beneficiaryReview: { received: true, comments: ['Beneficiary asks to correct the latest shipment date and the description of goods.'] },
    validityMonths: 3, issuedDate: iso('2026-10-15'),
    followUpLog: [{ dueDate: iso('2026-10-30'), checked: false }],
  },
];

const shipment005: Shipment = {
  id: 'SH-005', orderId: 'O-005', invoiceNo: 'NXT260615A', asPerProformaNo: 'NXT-260528',
  status: ShipmentStatus.Closed,
  lines: [{ id: 'SL-5', proformaLineId: 'FL-5-1', qty: 100, unitPriceUSD: 251.46 }],
  containers: [{ id: 'C-5', type: ContainerType.FT40, containerNo: 'MSCU0000123', sealNo: 'AA100001', cartons: 100, netKg: 7_400, grossKg: 8_100, cbm: 60 }],
  originalsAtBank: { confirmed: true, date: iso('2026-07-10') },
  docs: [], discrepancies: [],
  settlement: { decided: true, decidedBy: 'Import Manager', settled: true, permitHandoverRef: 'MAN-PERMIT-005', originalsCollected: true },
  dates: { loaded: iso('2026-06-28'), etaPort: iso('2026-07-08'), arrived: iso('2026-07-08') },
};

const shipment006: Shipment = {
  id: 'SH-006', orderId: 'O-006', invoiceNo: 'APX260925A', asPerProformaNo: 'APX-260818',
  status: ShipmentStatus.RevisionRequested,
  lines: [
    { id: 'SL-6a', proformaLineId: 'FL-6-1', qty: 20, unitPriceUSD: 210 },
    { id: 'SL-6b', proformaLineId: 'FL-6-2', qty: 10, unitPriceUSD: 221.485 },
  ],
  containers: [{ id: 'C-6', type: ContainerType.FT20, containerNo: 'TEMU0000456', sealNo: 'BB200002', cartons: 30, netKg: 3_100, grossKg: 3_400, cbm: 28 }],
  originalsAtBank: { confirmed: true, date: iso('2026-10-05') },
  docs: [], discrepancies: [
    {
      id: 'X-E', shipmentId: 'SH-006', code: 'UNIT_PRICE_MISMATCH', field: 'Commercial invoice unit price (line 1)',
      expected: 'USD 200.00 per proforma', actual: 'USD 210.00 on the invoice',
      severity: DiscrepancySeverity.Fail, status: DiscrepancyStatus.RevisionRequested,
      reason: 'Shipment value exceeds permit coverage for line 1.',
      revisionRequest: { date: iso('2026-10-10'), items: ['Correct unit price to USD 200.00'] },
    },
  ],
  settlement: { decided: false, settled: false },
  dates: { loaded: iso('2026-09-25'), etaPort: iso('2026-10-05'), arrived: iso('2026-10-05') },
};

const customs005: CustomsClearance = {
  id: 'CUS-005', orderId: 'O-005', shipmentId: 'SH-005', transitorId: 'T-COMET',
  freight: { invoiceRef: 'ESL-FR-005', invoiceDate: iso('2026-07-12'), settlementAdviceRef: 'WGB-SA-005' },
  deposit: { cpoRef: 'CPO-DEP-005', containerCount: { '20FT': 0, '40FT': 1, '40HC': 0 }, receiptRef: 'ESL-DR-005' },
  release: { formsPrinted: 2, settlementReceipt: 'ESL-SR-005', stampedAgreement: true },
  handover: {
    items: [
      { docType: DocumentType.BillOfLading, label: '1 original bill of lading', present: true },
      { docType: DocumentType.CommercialInvoice, label: '1 original chambered commercial invoice', present: true },
      { docType: DocumentType.PackingList, label: '1 original packing list', present: true },
      { docType: DocumentType.CertificateOfOrigin, label: '1 original certificate of origin', present: true },
      { docType: DocumentType.Insurance, label: 'Insurance papers original', present: true },
      { docType: DocumentType.FreightInvoice, label: 'Freight invoice and settlement advice', present: true },
      { docType: DocumentType.DepositCpo, label: 'Container deposit receipt', present: true },
      { docType: DocumentType.ReleaseAgreement, label: 'Release and agreement', present: true },
      { docType: DocumentType.Permit, label: 'Copy of the license', present: true },
      { docType: DocumentType.FxRequestForm, label: 'Submission form (signed on the copy)', present: true },
    ],
    recipientSignedCopy: true,
  },
  tax: { quoteAmountETB: 1_180_000, quoteDate: iso('2026-07-14'), cpoRef: 'CPO-TAX-005', deliveredDate: iso('2026-07-15'), paidDate: iso('2026-07-16') },
  dailyUpdates: [{ date: iso('2026-07-17'), note: 'Customs process finished; cargo removed.' }],
  removal: { decidedBy: 'Import Manager', date: iso('2026-07-18'), warehouseId: 'W-KALITI', warehousePayment: { bank: 'Commercial Bank', ref: 'TRF-005', date: iso('2026-07-18') } },
  coc: { lineIds: [] },
  deliveryNote: { signedBy: 'Warehouse responsible person', date: iso('2026-07-20') },
};

const closeOut005: CloseOut = {
  id: 'CO-005', orderId: 'O-005',
  financeSignOff: { signedBy: 'Finance Department', date: iso('2026-08-02') },
  nbRegistration: { declarationRef: 'DEC-005', commercialInvoiceRef: 'NXT260615A', date: iso('2026-08-01') },
  transitorCosts: { declaration: 45_000, removal: 30_000, other: 12_000 },
  eslInterchange: {
    inRefs: ['IN-0051', 'IN-0052'], depositCashSalesOriginal: true, blOriginal: true, sentDate: iso('2026-08-03'),
    printout: { received: true, depositETB: 200_000, demurrageETB: 0, refundETB: 200_000 },
  },
  monthlyRefundReports: [{ month: '2026-08', collectedBy: 'Liaison Officer', date: iso('2026-08-31') }],
};

const stockItems: ScmDb['stockItems'] = {
  'ST-1': { id: 'ST-1', productId: 'P-WM-BLDC', warehouseId: 'W-KALITI', onHand: 100, reserved: 5, held: 0, availableOnline: true, sync: { status: SyncStatus.Success, lastSyncedAt: iso('2026-10-19'), attempts: 1 } },
  'ST-2': { id: 'ST-2', productId: 'P-WM-16KG', warehouseId: 'W-MODJO', onHand: 0, reserved: 0, held: 0, availableOnline: false, sync: { status: SyncStatus.Pending, attempts: 0 } },
  'ST-3': { id: 'ST-3', productId: 'P-510SBS', warehouseId: 'W-KALITI', onHand: 8, reserved: 2, held: 3, availableOnline: false, sync: { status: SyncStatus.Failure, attempts: 2 } },
};

const stockMovements: ScmDb['stockMovements'] = {
  'SM-1': { id: 'SM-1', productId: 'P-WM-BLDC', warehouseId: 'W-KALITI', type: StockMovementType.Receipt, ref: 'GRN-005', qty: 100, date: iso('2026-07-20') },
  'SM-2': { id: 'SM-2', productId: 'P-WM-BLDC', warehouseId: 'W-KALITI', type: StockMovementType.Reservation, ref: 'ECOM-ORD-881', qty: -5, date: iso('2026-10-18') },
  'SM-3': { id: 'SM-3', productId: 'P-WM-16KG', warehouseId: 'W-MODJO', type: StockMovementType.Receipt, ref: 'IN-TRANSIT', qty: 432, date: iso('2026-10-06') },
};

const grns: ScmDb['grns'] = {
  'GRN-005': { id: 'GRN-005', shipmentId: 'SH-005', warehouseId: 'W-KALITI', lines: [{ proformaLineId: 'FL-5-1', qty: 100, damaged: 0, held: false }], receivedBy: 'Warehouse responsible person', date: iso('2026-07-20') },
};

// ---------------------------------------------------------------------------
// Activity log (sample order milestones)
// ---------------------------------------------------------------------------

const ts = (date: string, h = 9): string => `${date}T${String(h).padStart(2, '0')}:00:00`;

const activity: ActivityEntry[] = [
  { id: uid('A'), entityType: 'order', entityId: 'O-001', timestamp: ts('2026-08-29'), actorRole: 'Higher Management', action: 'Proforma approved', from: 'Pending Management Approval', to: 'Approved' },
  { id: uid('A'), entityType: 'fx', entityId: 'FX-001', timestamp: ts('2026-09-01'), actorRole: 'Liaison Officer', action: 'FX request submitted to Wegagen Bank (form, proforma, undertaking letters)' },
  { id: uid('A'), entityType: 'insurance', entityId: 'INS-001', timestamp: ts('2026-09-02'), actorRole: 'Operations Manager', action: 'Marine cargo insurance request submitted on ESW (while FX approval pending, SOP §1.7)' },
  { id: uid('A'), entityType: 'fx', entityId: 'FX-001', timestamp: ts('2026-09-10'), actorRole: 'Operations Manager', action: 'FX approval recorded (WGB/26/6857/FC1) — 15-day allocation window started', from: 'FX Requested', to: 'FX Approved' },
  { id: uid('A'), entityType: 'fx', entityId: 'FX-001', timestamp: ts('2026-09-11'), actorRole: 'Operations Manager', action: 'FX approval registered on ESW', from: 'FX Approved', to: 'FX Registered on ESW' },
  { id: uid('A'), entityType: 'insurance', entityId: 'INS-001', timestamp: ts('2026-09-28'), actorRole: 'Operations Manager', action: 'Insurance policy GISC/26/1496 approved; premium ETB 42,071.37 paid', from: 'Insurance Requested', to: 'Insurance Approved' },
  { id: uid('A'), entityType: 'permit', entityId: 'PER-001', timestamp: ts('2026-09-29'), actorRole: 'Operations Manager', action: 'Bank import permit request submitted on ESW (dual gate passed)' },
  { id: uid('A'), entityType: 'permit', entityId: 'PER-001', timestamp: ts('2026-10-14'), actorRole: 'Operations Manager', action: 'Bank permit WGBCPU01030122026 authorized; covers line 6 only (USD 39,661.92)', from: 'Permit Requested', to: 'Permit Approved' },
  { id: uid('A'), entityType: 'permit', entityId: 'PER-001', timestamp: ts('2026-10-15'), actorRole: 'Liaison Officer', action: 'ESW permit approval downloaded and sent to supplier (CAD)', from: 'Permit Approved', to: 'Permit Sent to Supplier' },
  { id: uid('A'), entityType: 'shipment', entityId: 'SH-001', timestamp: ts('2026-10-06'), actorRole: 'Operations Manager', action: 'Shipment 1 loaded in Djibouti (4 × 40HC, 432 washing machines)', from: 'Awaiting Shipment', to: 'Partially Shipped' },
  { id: uid('A'), entityType: 'shipment', entityId: 'SH-001', timestamp: ts('2026-10-16'), actorRole: 'Operations Manager', action: 'Original documents confirmed at Wegagen Bank (DHL)', from: 'Originals in Transit (DHL)', to: 'Originals at Bank' },
  { id: uid('A'), entityType: 'shipment', entityId: 'SH-001', timestamp: ts('2026-10-17'), actorRole: 'Operations Manager', action: 'Document verification pending — 4 discrepancies opened', from: 'Originals at Bank', to: 'Verification Pending' },
];

// ---------------------------------------------------------------------------
// Assemble db
// ---------------------------------------------------------------------------

export function buildSeedDb(): ScmDb {
  const shipments: ScmDb['shipments'] = { [sampleShipment.id]: { ...sampleShipment, discrepancies: seededDiscrepancies }, [shipment005.id]: shipment005, [shipment006.id]: shipment006 };
  const orders: ScmDb['orders'] = { [sampleOrder.id]: sampleOrder, ...Object.fromEntries(fakeOrders.map((o) => [o.id, o])) };
  const fxs2: ScmDb['fxAllocations'] = Object.fromEntries(fxs.map((f) => [f.id, f]));
  const ins2: ScmDb['insurancePolicies'] = Object.fromEntries(insurances.map((i) => [i.id, i]));
  const per2: ScmDb['bankPermits'] = Object.fromEntries(permits.map((p) => [p.id, p]));
  const lc2: ScmDb['lettersOfCredit'] = Object.fromEntries(lcs.map((l) => [l.id, l]));

  return {
    version: 1,
    demoToday: iso('2026-10-20'),
    simulateSyncFailure: false,
    ...masters,
    orders,
    fxAllocations: fxs2,
    insurancePolicies: ins2,
    bankPermits: per2,
    lettersOfCredit: lc2,
    shipments,
    customs: { [customs005.id]: customs005 },
    closeOuts: { [closeOut005.id]: closeOut005 },
    stockItems,
    stockMovements,
    grns,
    stockLots: {
      'LOT-001': { id: 'LOT-001', grnId: 'GRN-005', productId: 'P-WM-BLDC', warehouseId: 'W-KALITI', qtyReceived: 100, qtyDamaged: 0, held: false, receivedDate: iso('2026-07-20') },
    },
    activityLog: activity,
  };
}
