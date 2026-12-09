# SCM Data Model

One normalized in-memory store, entities linked by ID. Totals, balances, countdowns and match results are always derived. No real TINs, license or bank account numbers: placeholders everywhere.

## Entities

### ImportOrder
`id`, `orderNo` (derived display: proforma no.), `stage` (order machine), `paymentTerm: 'CAD' | 'LC' | 'TT'`, `supplierId`, `bankId`, `purchaseOrderRef?` (reference field, e.g. WGB/002/PO-00275/26), `managementApproval {approvedBy, date, comment?}`, `fxAllocationId?`, `insurancePolicyId?`, `permitId?`, `shipmentIds[]`, `activityLog[]`, `createdAt`.

### Proforma (1:1 with ImportOrder)
`proformaNo` (e.g. NLKM 280826), `proformaDate`, `validUntil?`, `currency: USD`, `incoterm` (FCA), `transportMode` (Sea/Air/Road), `originCountry`, `loadingPlace`, `dischargePlace`, `latestShipmentDate?`, `lines: ProformaLine[]`.

### ProformaLine
`id`, `lineNo`, `productId`, `hsCode`, `description`, `qty`, `unitPriceUSD`, `cocRequired: boolean` (derived from product category, GAP-5). Derived: `amountUSD = qty × unitPrice`, `remainingQty = qty − Σ(shipped)`, `remainingUSD`.

### FxAllocation
`id`, `orderId`, `bankId`, `requestRef`, `requestDate`, `undertakingLetters[]` (doc chips), `margin: {needed, letterRef, supplierName, invoiceValue, status}?` (GAP-6: reference + status only), `approval {ref (e.g. WGB/26/6857/FC1), date}` — `allocationValidUntil = approval.date + 15d` (derived, GAP-14 resolved), `eswRegistration {ref, date, attachedDocs[]}`, `allocationValidUntil = eswDate + 15d` (derived), `cancelledAmount?`, `cancellation {requested, reason, supplierConfirmationRef, creditedBackETB?}`.

### InsurancePolicy
`id`, `orderId`, `insurerId`, `branch`, `requestRef`, `requestDate`, `policyNo` (e.g. GISC/26/1496 — placeholder-safe), `policyDate`, `coveredLineIds[]`, `rateETBPerUSD` (4 dp), `etbEquivalent`, `contingencyPct` (10%), `sumInsured` (derived), `premium`, `premiumReceipt {no, paidDate}`, `amendments[]`, `partialShipmentLetters: {shipmentId, requestDate, policyNo, commercialInvoiceRef, issuedDate}`, `coverStatus`.

### BankPermit
`id`, `orderId`, `permitNo`, `appNo`, `approvalNo`, `authorizedDate`, `validUntil`, `paymentMethod` (CAD), `poRef {no, date, validUntil}`, `lpcoRef`, `eswTin`, `licenseNo` (placeholder), `coveredLineIds[]`, `amounts: {fcyUSD, etbEquivalent (header), etbLineTotal, freightUSD, insuranceUSD}` — header vs line ETB kept separate so the seeded discrepancy (a) is representable. `sentToSupplier {date, confirmedBy}?` (CAD).

### LetterOfCredit (LC orders)
`id`, `orderId`, `draftRef`, `draftDate`, `beneficiaryReview {received, comments[]}`, `corrections {madeOnCopy, sentDate}`, `finalRef`, `finalDate`, `sentToBeneficiaryDate`, `originalReceiptConfirmed`, `validityMonths` (default 3), `validUntil` (derived), `followUpLog: {dueDate, checked, checkedBy}[]` (15-day cadence, also for CAD).

### Shipment
`id`, `orderId`, `invoiceNo` (e.g. NLKM061026B — own number), `asPerProformaNo`, `status` (shipment machine), `lines: ShipmentLine[]`, `containers: Container[]`, `dhlTrackingNo?`, `originalsAtBank {confirmed, date}`, `docs: DocumentRecord[]`, `discrepancies: Discrepancy[]`, `settlement {decided, decidedBy, settled, permitHandoverRef, originalsCollected}`, `partial: boolean` (derived: shipped < proforma balance), `dates {loaded, etaPort, arrived?}`.

### ShipmentLine
`id`, `proformaLineId`, `qty`, `unitPriceUSD`, `amountUSD` (derived). Variance flag when `qty > remainingQty` at shipment creation.

### Container
`id`, `shipmentId`, `type: '20FT'|'40FT'|'40HC'`, `containerNo`, `sealNo`, `cartons`, `netKg`, `grossKg`, `cbm`. Deposit derived: 20FT→100,000 / 40FT(incl. 40HC)→200,000 ETB.

### DocumentRecord
`id`, `shipmentId/orderId`, `type: 'CI'|'PL'|'COO'|'BL'|'AWB'|'TWB'|'COC'|'permit'|'insurance'|'freightInvoice'|'settlementAdvice'|'depositCPO'|'releaseAgreement'|'deliveryNote'|'partialLetter'|'CPO_tax'`, `refNo`, `date`, `state: 'not_attached'|'draft'|'final'|'verified'`, `fileChip {name, size}` (simulated upload), `values: Partial<DocValues>` — typed fields captured for the verification matrix.

### Discrepancy
`id`, `shipmentId`, `code` (e.g. PERMIT_ETB_MISMATCH, ITEM_COUNT_MISMATCH, INSURANCE_SCOPE, ...), `field`, `expected`, `actual`, `severity: 'warn'|'fail'`, `status: 'open'|'revision_requested'|'resolved'|'accepted_with_reason'`, `reason`, `revisionRequest {date, items, supplierResponse?}`.

Seeded discrepancies (from the real documents):
- a) Permit header ETB 6,443,729.36 (PDF shows 6,443,729.3595) vs line ETB 6,444,613.82 (6,444,613.8203): difference 884.46, implying a rate slightly different from 162.4887 — severity Warn, type calculation-difference.
- b) Permit header "Total Count of Items = 8" but only one commodity line listed (this permit covers line 6 only, USD 39,661.92) — severity Warn, header/line inconsistency.
- c) Insurance policy GISC/26/1496 covers all 8 lines (sum insured 42,066,376.84 ETB) while shipment 1 carries only line 6 → partial shipment letter required [SOP §2.6] — severity Warn, action required.
- d) Packing list and truck waybill both write the carton total in words as "THREE HUNDRED TWENTY THREE" while the figure, per-container rows and commercial invoice all say 432 — severity Warn, words/figure mismatch, candidate for a supplier revision request.

### Permit coverage checks (user-confirmed)
- Import File shows an info-level, non-blocking warning listing proforma lines not yet covered by any permit (the sample: lines 1-5, 7, 8).
- Document Verification fails any shipment whose value exceeds the permit coverage for its lines.

### CustomsClearance
`id`, `orderId/shipmentId`, `freight {invoiceRef, invoiceDate, settlementAdviceRef, bank}`, `deposit {cpoRef, containers[], amountETB (derived), receiptRef}`, `release {formsPrinted, settlementReceipt, stampedAgreement}`, `transitorId`, `handover {items: 10-item checklist with doc refs, recipientSignedCopy, complete (derived)}`, `tax {quoteAmount, quoteDate, cpoRef, deliveredDate, paidDate}`, `dailyUpdates: {date, note}[]`, `removal {decidedBy, date, warehouseId, warehousePayment {bank: 'Commercial'|'United', ref, date}}`, `coc: {lineIds, cocDocRef, importReleasePermitRef, status}`, `deliveryNote {signedBy, date}`.

### CloseOut
`id`, `orderId`, `financeSignOff {signedBy, date}`, `nbRegistration {declarationRef, commercialInvoiceRef, date}`, `transitorCosts {declaration, removal, other, total}`, `eslInterchange {inRefs[], depositCashSalesOriginal, blOriginal, sentDate, printout {received, deposit, demurrage, refund, originalToFinance}}`, `monthlyRefundReports: {month, collectedBy, date}[]`.

### Master data
- `Supplier`: id, name (NEXT LLC), address, city, country, contact. (Reuse for mock orders.)
- `Product`: id, sku, description, hsCode, category, `cocRequired` (on for refrigerators/freezers — GAP-5), brand (Midea), specs.
- `Bank`: id, name (Wegagen — placeholders), branch, `settlementFormType: 'letter'|'form'`.
- `Transitor`, `Warehouse`, `ShippingLine`, `Insurer`: id, name, branch, contact.

### Inventory (all [Proposed])
- `StockItem`: productId, warehouseId, onHand, reserved (read-only mock from E-commerce), held (reason: awaiting COC/IRP or damage), inTransit (from open shipments), availableToSell (derived). `availableOnline` toggle + sync status per SKU.
- `StockMovement`: id, type: 'Receipt'|'Transfer'|'Adjustment'|'Reservation'|'Release', ref, qty (signed), reasonCode (adjustments), approval, date. Reservation/Release entries are mock-injected, read-only.
- `EcommerceSyncAdapter` interface: `sync(sku, availability): SyncResult`; mock implementation writes a simulated sync log (success/failure/retry).
- `Grn`: id, shipmentId, warehouseId, lines (checked vs delivery note + packing list: qty, damage), receivedBy, date.

### ActivityLog
`id`, `entityType`, `entityId`, `timestamp`, `actorRole`, `action`, `from`, `to`, `detail`. Written automatically on every transition, approval and document event.

## Derived figures (never stored)
- Proforma total: Σ line amounts → 235,352.74 for the sample.
- Unshipped balance: proforma total − Σ shipped amounts → 195,690.82 (lines 1-5, 7, 8).
- Deposit: containers × rate → 4 × 200,000 = 800,000 ETB.
- FX countdown: `allocationValidUntil − DEMO_TODAY`.
- Verification matrix: computed by the matching engine (proforma vs shipment docs vs permit), producing pass/warn/fail per field.

## Seed data plan
Sample order `NLKM 280826` exactly per brief Section 7 (CAD, permit covers line 6 only, shipment 1 with 4 × 40HC containers and full container/seal data). Plus 5 fake orders: awaiting FX approval; LC at draft-LC-under-beneficiary-review; TT near the 50,000 cap; fully received; one with an open discrepancy. One shared supplier/bank master. `DEMO_TODAY = 2026-10-20`.
