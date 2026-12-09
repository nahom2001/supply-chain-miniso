# SCM Workflow Map

Maps every documented workflow step to the screen that implements it. Source tags: [WF n] = Procurement Workflow section n, [SOP §x.y] = Import SOP section x step y, [B] = brief Section 4/5.

> Sources: `procurement-workflow.md` (WF), `import-sop.md` (full transcription of the scanned Import SOP — replaces the "rely on brief Section 4" caveat), `shipment-documents-transcription.md` (CI, COO, PL, TWB). Step numbering verified against the transcriptions: SOP Section 1 has 12 steps, Section 2 has 7, Section 3 has 12, Section 4 has 5, matching the [SOP §x.y] tags used here.

## A. Order and bank setup

| Step | Documented rule | Screen / action | Tag |
|---|---|---|---|
| 1. Approved proforma to Operations Manager | Proforma must be management-approved before the workflow starts | Import Orders → Create/Edit Proforma → "Submit for Management Approval"; Approval queue under Dashboard → My pending actions | [WF 2.1; SOP §1.1] [Documented] |
| 2. FX request at the bank named by the Import Manager | FX request form filled from the proforma + proforma + undertaking letters | Import File → Bank and FX tab → "New FX Request" (Drawer: bank from master data, form auto-filled from proforma lines) | [SOP §1.2; WF 2.2] [Documented] |
| 3. Margin request (if the Import Manager requires it) | Letter must state supplier name and invoice value | Bank and FX tab → "New Margin Request" (letter reference, supplier, invoice value, status) | [SOP §1.3] [Documented] |
| 4. Check FX approval, then margin approval | Sequence: FX approved before margin | Status machine guard; approval checkboxes with reference/date capture | [SOP §1.4-1.5] [Documented] |
| 5. Register FX approval on ESW; attach proforma, license copy, TIN copy | Allocation valid 15 days from the **bank's allocation confirmation**; ESW registration must happen inside that window (GAP-14 resolved) | Bank and FX tab → ESW Registration form; FxCountdownTag component | [SOP §1.6; WF 2.3] [Documented] |
| 6. Marine cargo insurance request on ESW | Submitted **while the FX request is still awaiting approval** (SOP §1.7 wording: "Till the foreign currency request is approved submit request for manrine cargo insurance"), because the approved insurance must be attached to the permit request (GAP-1 resolved: parallel) | Insurance tab → "New Insurance Request"; guard: FX Requested | [SOP §1.7; WF 2.4] [Documented] |
| 7. Bank import permit request on ESW | Requires BOTH FX approval (SOP §1.8) AND approved insurance attached (WF 2.5); attach proforma, LC application form (LC only), undertaking forms, license, TIN | Permit / LC tab → "New Bank Permit Request"; document checklist; dual guard | [SOP §1.8; WF 2.5] [Documented] |
| 8a. CAD: send ESW permit approval to the supplier | Only after permit approved (guard) | Permit / LC tab → "Send Permit to Supplier" | [SOP §1.9; WF 2.6] [Documented] |
| 8b. LC cycle: draft LC → beneficiary check → corrections on the copy → final LC (1 day later) → send → confirm original received | LC validity commonly 3 months | Permit / LC tab → LC cycle panel (draft, corrections, final, send, confirm) with validity tracking | [SOP §1.9-1.12] [Documented] |
| 8c. TT: no step flow documented | Simple flow proposed | Permit / LC tab → TT flow (approval, bank TT request, payment confirmation) | [Proposed] |
| 9. 15-day follow-up on LC/CAD document validity | Recurring check | Follow-up log on Permit / LC tab; Dashboard "permits/LCs nearing expiry" KPI | [WF 3] [Documented] |

## B. Shipment and documents

| Step | Documented rule | Screen / action | Tag |
|---|---|---|---|
| 10. Follow shipment with the supplier; ship before latest shipment date; report problems to the Import Manager | Alert on latest-shipment-date approach | Shipments tab → tracking Timeline; Dashboard "shipments in transit" and date alerts | [SOP §2.1] [Documented] |
| 11. Draft documents after loading: check, request amendments, confirm | Draft-doc review cycle | Shipments tab → draft document review panel (Pass/Warn/Fail per document, amendment request with reasons) | [SOP §2.2-2.3] [Documented] |
| 12. Track originals by DHL number; confirm arrival at the bank | DHL tracking number recorded | Shipments tab → DHL tracking field + bank-receipt confirmation | [SOP §2.4-2.5] [Documented] |
| 13. Verify supplier documents against proforma and permit; management approval; discrepancies trigger revision; quantities may vary | Verification matrix with Pass/Warn/Fail. Fails any shipment value exceeding permit coverage; Import File shows an info-level warning listing proforma lines not yet covered by any permit | Document Verification screen (three-way comparison, see brief Section 9) | [WF 5] [Documented] + [Proposed coverage checks] |
| 14. Partial shipment: manual permit typed by liaison; policy number + scanned CI sent to the insurance team (Telegram) for a partial shipment letter; balance cancellation if the supplier confirms nothing more will ship | Partial shipments normal; cancellation only when shipped < proforma AND supplier confirmation recorded | Shipments tab → "Partial shipment letter" action; Permit / LC tab → "Cancel unshipped balance" (guarded by supplier-confirmation record) | [SOP §2.6; WF 6] [Documented] |
| 15. Settlement decision: settle right away (manual signed/stamped permit, bank settles, originals collected) | Manager decides timing | Document Verification → settlement panel; originals-collection confirmation | [SOP §2.7] [Documented] |

## C. Freight, container deposit, customs

| Step | Documented rule | Screen / action | Tag |
|---|---|---|---|
| 16. Original BL to ESL for freight invoice; copy of BL + CI taken after bank confirms receipt | BL copy gating | Freight and Deposits tab → freight invoice request; shipment tracking copy | [SOP §3.1] [Documented] |
| 17. Freight invoice to the bank for a freight settlement advice (letter or form by bank) | Bank-dependent form | Freight and Deposits tab → settlement advice capture | [SOP §3.2] [Documented] |
| 18. CPO for container deposit: 20FT 100,000 / 40FT 200,000 (ETB) | Rate table enforced | Freight and Deposits tab → deposit CPO (auto-calculated from containers) | [SOP §3.3] [Documented] |
| 19. 2 release forms printed, filled, signed, stamped; package to ESL; settlement receipt + stamped release agreement returned | Release form handling | Freight and Deposits tab → ESL release panel with checklist | [SOP §3.4-3.5] [Documented] |
| 20. Transitor handover package: 10 items, recipient signs the copy | Handover incomplete until all 10 checked (hard guard) | Customs and Clearance tab → handover checklist (10 items, signed-copy flag) | [SOP §3.6] [Documented] |
| 21. Tax amount from transitor a day later; Finance prepares tax CPO; liaison delivers; daily updates | Tax CPO workflow | Customs and Clearance tab → tax quote, CPO, daily-update log | [SOP §3.7-3.8] [Documented] |
| 22. Removal date and warehouse decided by the Import Manager; warehouse payment via commercial bank or United Bank; COC items need Import Release Permit | COC guard before release | Customs and Clearance tab → removal decision, warehouse payment; COC/IRP record per COC-flagged product | [SOP §3.9-3.11; WF 8] [Documented] |
| 23. Delivery note signed at unloading | Signed by the responsible person | Customs and Clearance tab → delivery note; feeds Receiving (GRN) | [SOP §3.12] [Documented] |

## D. Close-out

| Step | Documented rule | Screen / action | Tag |
|---|---|---|---|
| 24. Finance receives and signs the full document set; transitor sends declaration, removal and other costs | Finance sign-off | Close-out tab → document set + sign-off; transitor cost capture | [SOP §4.1] [Documented] |
| 25. Declaration and commercial invoice to the National Bank for registration | NB registration | Close-out tab → NB registration record | [SOP §4.2] [Documented] |
| 26. Interchanges (IN), deposit cash sales original and original BL to ESL; ESL printout of deposit, demurrage, refund; original to Finance | Refund tracking | Close-out tab → ESL interchange + refund panel; Dashboard "deposit refunds pending" | [SOP §4.3-4.4] [Documented] |
| 27. Monthly: liaison collects the ESL refund report | Recurring | Close-out tab → monthly refund report log | [SOP §4.5] [Documented] |

## Roles in the workflow

| Role | Owns (documented) | Tag |
|---|---|---|
| Import Manager | Approved proforma choice, bank choice, margin decision, settlement timing, removal date, warehouse | [B] [Documented] |
| Operations Manager (WF: Procurement/Logistics Manager) | Runs the procedure end to end | [B] [Documented] |
| Liaison Officers | Physical submission/collection at bank, insurer, ESL, National Bank, transitor | [B] [Documented] |
| Higher Management | Approves proformas and document verification | [WF 1.1, 5] [Documented] |
| Finance Department | CPOs, signs the package copy, receives transitor costs, collects interchanges | [B] [Documented] |
| Warehouse responsible person | Signs the delivery note | [SOP §3.12] [Documented] |
| Transitor / clearing agent | Customs clearance, tax quote, daily updates, cost requests | [B] [Documented] |

Out of scope (explicitly excluded): Purchase Requisition, Purchase Order creation, Procurement Planning modules. "Purchase Order No." is a reference field captured on the bank permit and shipment [B] [Documented].
