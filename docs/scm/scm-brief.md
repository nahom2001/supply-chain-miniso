# K-Mikedem Supply Chain ERP Module: Frontend-Only Prototype

## 1. Context and role
K-Mikedem imports consumer appliances (refrigerators, washing machines, air conditioners) and sells them through an online store. The E-commerce frontend already exists and is nearly complete. Your task is the Supply Chain Management (SCM) module of the ERP: a frontend-only prototype in React + Ant Design 5 that reproduces the company's real import workflow, from approved proforma invoice to goods in the warehouse and close-out with Finance.

Act as a combined Senior ERP Business Analyst, Supply Chain Consultant, ERP Functional Architect, Senior UI/UX Designer and Senior React Developer.

Source documents are in `docs/scm/source/`: the Import SOP, the Procurement Workflow (`procurement-workflow.md`), and a real sample shipment file set.

Source tags used below: [WF n] = Procurement Workflow section n; [SOP §x.y] = Import SOP section x, step y.

## 2. Strict scope: frontend only
Do NOT implement: backend services, database connections, real API calls (no fetch/axios/WebSocket/SDK calls), authentication, server-side logic, secrets or env variables.

Instead:
- Keep all data in a typed, in-memory mock data layer (optionally persisted to localStorage) with a visible "Reset demo data" action.
- Access data only through async service functions with simulated latency (300-600 ms), so a real API can replace them later without touching UI components. These services make no network calls.
- A header "Viewing as" role switcher is a demo control, not authentication. It only changes which actions and queues are visible.
- Simulate what a backend would do: status transitions, validation, generated reference numbers, activity-log entries, notifications.
- Do not rebuild or restyle the E-commerce app. Touch existing files only to register SCM routes and navigation.
- Add no new dependencies unless you list them with a justification in the Phase 1 report. Prefer what is already installed. Ant Design 5 has no chart components, so check for an installed chart library before drawing charts; otherwise use Statistic, Progress and Table.
- Use the project's existing language and conventions. If undecided, use TypeScript.

## 3. Working method (phased)
Phase 0, Inspect (no code): project structure, router, layout, theme tokens, Ant Design version, state management, and how E-commerce models products and stock. Report in 15 lines or fewer.
Phase 1, Specification (docs only): create `docs/scm/` with workflow-map.md, module-map.md, status-machines.md, data-model.md and assumptions-and-gaps.md. Tag every rule and feature [Documented] or [Proposed].
Phase 2, Foundation: domain types and enums, status machines and guards, mock data and services, role/permission helper, shared components (StatusTag, MoneyText, FxCountdownTag, DocumentChecklist, StageSteps, ActivityTimeline), layout and navigation.
Phase 3, Modules: build in the order of Section 6; finish each one fully before the next.
Phase 4, Integration and QA: Section 12.
After Phases 1 and 2, print a short checkpoint (what was decided, open questions) and continue unless a blocking ambiguity exists.

## 4. Documented workflow (source of truth)
Payment terms: CAD (cash against documents), LC (letter of credit), TT (advance payment, maximum USD 50,000) [WF].

Actors: Import Manager (supplies the approved proforma; chooses the bank; decides on margin request, settlement timing, removal date and warehouse). Operations Manager (runs the procedure; WF calls this actor "Procurement/Logistics Manager"). Liaison Officers (physically submit and collect documents at the bank, insurer, ESL, National Bank and transitor). Higher Management (approves proformas and document verification). Finance Department (prepares CPOs, signs the document package copy, receives transitor costs, collects interchanges). Transitor / clearing agent. Warehouse responsible person (signs delivery note). External: supplier/beneficiary, bank, insurer, ESW portal (esw.et), Ethiopian Shipping Lines (ESL), National Bank of Ethiopia, regulatory authority (COC / import release permit).

### A. Order and bank setup
1. Approved proforma goes to the Operations Manager [WF 2.1; SOP §1.1].
2. FX request at the bank the Import Manager names: FX request form filled from the proforma, the proforma, undertaking letters per bank requirement [SOP §1.2; WF 2.2].
3. If the Import Manager says a margin request is needed: margin letter (must state supplier name and invoice value) plus proforma [SOP §1.3].
4. Check the bank approved the FX request, then the margin request [SOP §1.4-1.5].
5. Register the FX approval on ESW based on the proforma and agreed payment term (attach proforma, license copy, TIN copy) and follow up with the bank. Allocation is valid 15 days [SOP §1.6; WF 2.3].
6. Marine cargo insurance request on ESW (proforma, license copy, TIN copy). The approved insurance must be attached to the bank permit request [SOP §1.7; WF 2.4].
7. Bank import permit request on ESW (proforma, LC application form, undertaking forms, license, TIN); follow up with the bank [SOP §1.8; WF 2.5].
8. CAD: download the ESW permit approval and send it to the supplier [SOP §1.9; WF 2.6]. LC: ask the bank for the draft LC, send it to the beneficiary to check, send corrections (made on the copy) to the bank via liaison, ask for the final LC one day later, send it to the beneficiary and confirm the original was received [SOP §1.9-1.12]. LC validity is commonly 3 months. TT: no step flow documented (see Section 14).
9. Every 15 days: follow-up check on LC / CAD document validity [WF 3].

### B. Shipment and documents
10. Follow the shipment with the supplier; make sure it ships before the latest shipment date; report problems to the Import Manager immediately [SOP §2.1].
11. After loading, the supplier emails draft documents. Check them, request amendments, then confirm so the supplier finalizes and sends to the bank [SOP §2.2-2.3].
12. Track original documents via the supplier's DHL tracking number; confirm with the bank that originals arrived [SOP §2.4-2.5].
13. Verify supplier documents against the proforma and bank permit. Formal management approval is required. Discrepancies trigger a revision request to the supplier. Quantities may vary per shipment [WF 5].
14. Partial shipment: liaison types a manual permit and sends the policy number plus the scanned commercial invoice (via Telegram) to the insurance team to get the partial shipment letter [SOP §2.6]. If the supplier confirms nothing more will ship, request cancellation of the remaining allocated bank amount. CAD: credited back in ETB. TT: returned to the company bank account [WF 6].
15. The manager decides whether documents are settled right away. If yes, liaison takes the manual signed and stamped permit, the bank settles, and the original documents are collected [SOP §2.7].

### C. Freight, container deposit, customs
16. Original bill of lading goes to ESL to request the freight invoice. A copy of the BL and commercial invoice can be taken after the bank confirms receipt, to track the shipment [SOP §3.1].
17. Freight invoice goes to the bank for a freight settlement advice (requirement varies by bank: letter or form) [SOP §3.2].
18. Containerized goods: Finance prepares a CPO for the container deposit (20FT: 100,000; 40FT: 200,000; currency implied birr) [SOP §3.3].
19. Print 2 release forms, fill, sign, stamp. Take freight invoices, settlement advices, deposit CPO and release agreement forms to ESL, which converts advice + CPO into a settlement receipt and returns the stamped release agreement [SOP §3.4-3.5].
20. Transitor handover package: 1 original BL, 1 original chambered commercial invoice, 1 original packing list, 1 original certificate of origin, original insurance papers, freight invoice + settlement advice, container deposit receipt, release agreement, copy of license, submission form (the recipient signs the copy) [SOP §3.6].
21. A day later the transitor sends the tax amount, Finance prepares the tax CPO, liaison delivers it to the transitor. After tax is paid, daily updates come from the transitor [SOP §3.7-3.8].
22. After customs, the transitor asks when to remove the cargo and to which warehouse; the Import Manager decides. The transitor sends the warehouse payment request and the company transfers via commercial bank or United Bank [SOP §3.9-3.11]. COC items: obtain an Import Release Permit by presenting the COC to the regulator. COC-exempt items proceed with standard release [WF 8].
23. At unloading, the responsible person signs the delivery note [SOP §3.12].

### D. Close-out
24. Finance receives a copy of the full document set and signs it; the transitor sends declaration, removal and other costs to Finance [SOP §4.1, N.B.].
25. Declaration and commercial invoice go to the National Bank for registration [SOP §4.2].
26. Once Finance has all interchanges, send interchanges (IN), container deposit cash sales original and original BL to ESL. ESL provides a printout listing deposit, demurrage and refund; the original goes to Finance [SOP §4.3-4.4].
27. At the end of every month, liaison collects the ESL refund report [SOP §4.5].

Required supplier documents [WF 4]: Commercial Invoice, Packing List, Certificate of Origin, waybill (Bill of Lading for sea, Air Waybill for air, Truck Waybill for road), and COC depending on item type (e.g., refrigerators and chest freezers).

## 5. Documented rules to enforce in the UI
- TT advance payment cannot exceed USD 50,000 (hard validation).
- FX allocation is valid 15 days: show a countdown, warn as it nears expiry, show "Expired" after.
- LC validity is commonly 3 months; LC/CAD validity is followed up every 15 days.
- Insurance request needs the preceding approvals; bank permit entry needs approved insurance.
- Proformas and document verification require Higher Management approval.
- Shipped quantity may differ from the proforma; partial shipments are normal.
- A bank-amount cancellation applies only when shipped is less than proforma AND the supplier has confirmed no further shipment.
- COC-controlled items need COC plus an Import Release Permit before customs release.
- The transitor handover is not complete until all 10 package items are checked.
- Container deposit rates: 20FT = 100,000, 40FT = 200,000.

## 6. Module structure (build in this order)
Do NOT build standalone Purchase Requisition, Purchase Order or Procurement Planning modules: the SOPs start from an approved proforma. "Purchase Order No." (e.g., WGB/002/PO-00275/26) is a reference field captured on the bank permit and shipment.

### Overview
- Dashboard: KPIs from the SOPs: import files by stage, FX allocations expiring soon, permits/LCs nearing expiry, pending management approvals, shipments in transit, document sets awaiting verification, open discrepancies, unshipped balances awaiting a cancellation decision, container deposits outstanding, tax CPOs pending, expected deliveries, deposit refunds pending, plus a role-based "My pending actions" list. Include incoming vs available stock and E-commerce sync health [Proposed].

### Import Operations [Documented]
- Import Orders: list (search, filters for status/stage/supplier/bank/payment term) and an Import File detail hub with a stage tracker (Steps) and tabs: Summary and timeline, Proforma lines, Bank and FX, Insurance, Permit / LC, Shipments, Documents, Freight and Deposits, Customs, Close-out, Activity log. Create/edit proforma (header + lines, payment-term rules, management approval).
- Bank and FX: FX requests, margin requests, ESW FX registration with 15-day countdown.
- Insurance: requests, policy, premium receipt, amendments, partial shipment letters.
- Permits and LCs: bank import permits; LC draft, corrections and final-LC cycle; validity tracking and 15-day follow-up log; cancellation of unshipped balance.
- Shipments: per-shipment tracking (draft documents, amendments, DHL tracking, bank receipt of originals), containers and seals, partial shipments, latest-shipment-date alerts.
- Document Verification: Section 9.
- Freight and Container Deposits: freight invoice, bank settlement advice, deposit CPO, release agreement, refund tracking.
- Customs and Clearance: transitor handover checklist, tax quote and CPO, daily updates, removal date and warehouse decision, warehouse payment, delivery note.
- Close-out: Finance sign-off, National Bank registration, ESL refund report.

### Inventory and Sales Availability [Proposed, clearly separated]
- Receiving (GRN), Warehouse Stock, Stock Movements, Adjustments, E-commerce Availability (Section 10).

### Master Data and Reports
- Suppliers, Products (HS code, category, COC-required flag), Banks, Transitors, Warehouses, Shipping Lines; operational reports.

Each queue page lists work across orders, offers contextual actions by status and role, and links back to the Import File.

## 7. Seed data: the real sample shipment
Use these records so the demo is faithful. Do NOT copy TINs, license numbers, bank account numbers or IBANs from the PDFs; use placeholders.

**Import order:** Proforma NLKM 280826 dated 28/08/2026. Supplier NEXT LLC (Sharjah, UAE). Origin China. Terms FCA, road, Djibouti to Modjo / Comet Dry Port. Bank: Wegagen Bank, head office branch. Payment: CAD. Total USD 235,352.74, 8 lines:

| # | HS code | Description | Qty | Unit USD | Amount USD |
|---|---------|-------------|-----|----------|------------|
| 1 | 84182190 | 510L SBS no-frost refrigerator (Midea) | 96 | 200.00 | 19,200.00 |
| 2 | 84182190 | 424L four-door refrigerator (Midea) | 110 | 220.00 | 24,200.00 |
| 3 | 84182190 | 700L side-by-side no-frost refrigerator | 48 | 402.81 | 19,334.88 |
| 4 | 84182190 | 700L side-by-side no-frost refrigerator | 48 | 508.81 | 24,422.88 |
| 5 | 84502020 | Washing machine BLDC inverter / Lunar Dial / Auto | 306 | 251.46 | 76,946.76 |
| 6 | 84502020 | Washing machine MA512W160/T 16 kg (metal body / pump / soft-close glass) | 432 | 91.81 | 39,661.92 |
| 7 | 84151000 | Air conditioner, inverter | 20 | 221.485 | 4,429.70 |
| 8 | 84151000 | Air conditioner, inverter | 40 | 678.915 | 27,156.60 |

**Marine insurance (amended):** Global Insurance Company S.C., Central Addis branch. Policy GISC/26/1496 dated 28/09/2026; covers all 8 lines. Rate 162.4887 ETB/USD; ETB equivalent 38,242,160.76; contingency 10% = 3,824,216.08; sum insured 42,066,376.84. Premium ETB 42,071.37 paid 28/09/2026 (receipt 126D5D6CE772-0000636740, bill GISC2609660931).

**Bank FX and permit:** FX approval WGB/26/6857/FC1; application WGB/26/7043; permit WGBCPU01030122026 authorized 14/10/2026, valid until 11/02/2027; PO WGB/002/PO-00275/26 dated 06/10/2026 (PO validity 04/01/2027). The permit covers line 6 only: USD 39,661.92.

**Shipment 1 (partial):** commercial invoice NLKM061026B dated 06/10/2026, 432 washing machines. Certificate of Origin 261006126 (Sharjah Chamber of Commerce and Industry) dated 07/10/2026. Truck waybill TR0026/06/10/26B issued by Transcend General Trading FZE on behalf of NEXT LLC; consignee "to the order of Wegagen Bank", notify party K-Mikedem; Djibouti to Modjo / Comet Dry Port; freight payable at destination. 4 x 40HC containers, each 108 cartons, 5,032.80 kg net, 5,643.00 kg gross, 55.01 CBM: PCIU9190468 (seal CX0927252), GCXU5178148 (CX0927253), FFAU5147810 (CX0927255), PCIU9608183 (CX0927254). Totals: 432 cartons, 20,131.20 kg net, 22,572.00 kg gross, 220.04 CBM.

**Derived:** unshipped balance USD 195,690.82 (lines 1-5, 7, 8). If the SOP container-deposit rule applies, 4 x 40FT = 800,000.

Also create 4-6 additional mock import orders (clearly fake) in other stages and payment terms: one awaiting FX approval, one LC with draft LC under beneficiary review, one TT near the USD 50,000 limit, one fully received, one with an open discrepancy. Reuse the same supplier, product and bank master data. Set one DEMO_TODAY constant (suggest 2026-10-20) so all countdowns are consistent. Dates display as DD/MM/YYYY (as in the source documents); amounts show USD or ETB with 2 decimals and FX rates with 4.

## 8. Status machines and guards
Model the order stages and shipment statuses as a config-driven state machine (allowed transitions, guard conditions, role permissions). Show only valid next actions; disabled actions explain why. Every transition writes an activity-log entry and shows a toast.

**Order level:** Draft, Pending Management Approval, Approved, FX Requested, Margin Requested (optional), FX Approved (bank), FX Registered on ESW, Insurance Requested, Insurance Approved, Permit Requested, Permit Approved, then CAD: Permit Sent to Supplier / LC: Draft LC with Beneficiary, LC Corrections, Final LC Issued, LC Sent; then Awaiting Shipment, Partially Shipped / Fully Shipped, Balance Cancellation Requested (optional), Closed. Cancelled is a side state.

**Shipment level:** Awaiting Draft Docs, Draft Docs Under Review, Amendment Requested, Docs Finalized, Originals in Transit (DHL), Originals at Bank, Verification Pending, Revision Requested, Verification Approved, Settlement Decision Pending, Settled, Freight Invoice Requested, Freight Settled, Container Deposit Paid, Released by ESL, Handed to Transitor, Tax Quoted, Tax Paid, In Customs, Awaiting Removal Instruction, Removal Scheduled, Delivered to Warehouse, Received (GRN, Proposed), Finance Close-out, Deposit Refund Pending, Closed.

**Guards:** see Section 5. Add: cannot send a CAD permit to the supplier before the permit is approved; cannot mark a transitor handover complete with missing package items; cannot request balance cancellation without a recorded supplier confirmation; COC items cannot reach "Released" without COC and Import Release Permit recorded.

## 9. Document Verification screen (core feature)
Three-way comparison: supplier documents (commercial invoice, packing list, certificate of origin, waybill, COC where required) against the proforma and the bank permit. Show a matrix with Pass / Warn / Fail and side-by-side values for: supplier, consignee and notify party, proforma and PO references (shipment invoices have their own numbers, e.g. NLKM061026B, and say "as per proforma NLKM 280826"), models and descriptions, quantity (variance allowed per shipment, but flag when it exceeds the remaining proforma balance), unit price, shipment value against permit amount and remaining allocation, HS code, country of origin, incoterm, payment term, loading and discharge place, transport mode, dates against permit/LC validity and latest shipment date, and packing list totals against waybill (cartons, net/gross weight, CBM, containers and seals).

Actions: Higher Management approves; anyone authorized requests revision from the supplier (reason, revision record, status Revision Requested); record revised documents and re-run. Approval is blocked while Fail items are open [Proposed: allow approval with a recorded reason].

Seed deliberate discrepancies from the real documents so the screen has something to catch:
- a) The permit header ETB equivalent (6,443,729.36) differs from its line-level ETB (6,444,613.82); a difference of 884.46 that implies a slightly different rate than 162.4887.
- b) The permit header says Total Count of Items = 8, but it lists one commodity line.
- c) The insurance covers all 8 lines while this shipment carries only line 6, so a partial shipment letter is needed [SOP §2.6].

## 10. Inventory and E-commerce integration [Proposed; the SOPs stop at the signed delivery note]
- Receiving (GRN) converts delivered shipment lines into stock per warehouse, checked against delivery note and packing list (quantity, damage).
- Stock figures: On hand, Reserved (by online orders, read-only mock), Held (awaiting COC / release permit, or damaged), In transit (from open shipments, never sellable), Available to sell = On hand - Reserved - Held.
- Per-SKU "Available online" toggle and a sync status with a simulated sync log (success, failure, retry), implemented behind a mock EcommerceSyncAdapter interface. Do not modify the E-commerce app.
- Stock movements ledger: Receipt (from shipment), Transfer, Adjustment (reason code, approval), Reservation/Release (read-only, from E-commerce).
- Keep this compact. Do not build quality-inspection or requisition modules.

## 11. UI/UX requirements
- Professional enterprise ERP look using Ant Design 5 properly: ConfigProvider theme tokens, the App component for message/notification/modal, Layout with Sider and grouped Menu, Breadcrumb, header with role switcher and notification Badge.
- Use the right component per task: Table (search, filters, sorting, pagination, row actions, `scroll.x`), Descriptions for record headers, Steps for stage tracking, Timeline for activity and shipment progress, Tabs for the Import File, Drawer for quick actions and forms, Modal.confirm for irreversible actions, Form with validation, Upload (simulated file chips) for documents, Statistic/Progress for KPIs, Alert for guard warnings, Empty/Skeleton/Result for empty and loading states.
- One central status-to-color map; consistent table, filter and action patterns; do not force every screen into the same layout.
- Desktop first; collapsible sidebar; tables scroll horizontally on small screens.
- Prefer clarity over decoration. Plain labels, no unexplained abbreviations in the UI (use tooltips for CPO, COC, LPCO, CAD, LC, TT).

## 12. Code structure and quality
Suggested layout (adapt to project conventions): `src/modules/scm/` containing routes, layout, pages/, components/, domain/ (types, enums, statusMachine, rules, matching, permissions), mock/ (seed data, store), services/, hooks/, utils/ (format, dates).
- One normalized store, entities linked by ID; totals, balances, countdowns and match results are derived, never hard-coded.
- Cross-links everywhere (order to shipment to document to container, and back).
- Small reusable components; no duplicated status maps; lazy-loaded routes.
- Run typecheck, lint and build at the end of each phase.

## 13. Definition of done
- No dead buttons: every visible action works or is not rendered.
- Every list row opens a detail view; every state change updates all related screens.
- Switching the demo role changes the available actions and queues.
- The sample shipment can be walked through end to end (A to D) with correct guards.
- Figures reconcile across screens (permit amount vs proforma vs unshipped balance).
- Build, typecheck and lint pass; no console errors; E-commerce routes and behavior unchanged.

Final deliverable: a short report with (1) what was built, (2) a table mapping each SOP step to its screen, (3) assumptions and open questions, (4) a demo walkthrough script for the sample shipment.

## 14. Flag, don't decide
Do not silently resolve these; record each in assumptions-and-gaps.md, apply the stated default, and make it a single config flag:
1. Insurance timing: WF says preceding approvals must be complete first; the SOP says to submit insurance while FX approval is still pending. Default: sequential (stricter).
2. Role names differ across documents (Procurement/Logistics Manager vs Operations Manager vs Import Manager). Default: three separate roles.
3. Do the ESL freight and container-deposit steps apply to road shipments? The SOP assumes a bill of lading; the sample is containerized by truck, freight payable at destination. Default: stage enabled for containerized shipments, skippable with a reason.
4. TT: only the USD 50,000 cap is documented; no step flow. Default: simple flow (approval, bank TT request, payment confirmation, shipment follow-up), tagged [Proposed].
5. COC list: "depending on item type (e.g., refrigerators and chest freezers)". Default: configurable per product category, on for refrigerators and freezers.
6. "Margin request" is not defined. Default: capture request letter reference, supplier name, invoice value and status only.
7. Who creates the Purchase Order number (company or bank/ESW) is unclear. Default: a reference field.
8. Exchange-rate source is unspecified. Default: each document stores its own rate; no auto-conversion.
9. Receiving, inspection and stock rules are not documented. Section 10 is a labeled proposal.
