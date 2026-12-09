# Assumptions and Gaps

Every item flagged, not silently decided. Each of the brief's Section 14 items gets a `SCM_CONFIG` flag with the stated default, changeable in one place (`src/modules/scm/domain/config.ts`).

## Brief Section 14 flags

| ID | Gap | Default (applied) | Config flag |
|---|---|---|---|
| GAP-1 | ~~Insurance timing conflict~~ **Resolved:** SOP §1.7 (transcribed) says to submit the insurance request while the FX request is still awaiting approval, because approved insurance must be attached to the permit request. Insurance request allowed once the FX request is submitted; permit request keeps the dual gate (FX Approved AND Insurance Approved). Single config flag `INSURANCE_PARALLEL: true` | resolved 2026-10 (user + transcription) |
| GAP-2 | Role names differ across documents (Procurement/Logistics Manager vs Operations Manager vs Import Manager) | Three separate roles; Operations Manager runs the procedure | `ROLE_MODEL: 'three'` |
| GAP-3 | Do ESL freight and container-deposit steps apply to road shipments? SOP assumes a bill of lading; the sample is containerized by truck, freight payable at destination | Freight/deposit stages enabled for containerized shipments, skippable with a recorded reason | `FREIGHT_FOR_CONTAINERIZED: true` |
| GAP-4 | TT: only the USD 50,000 cap documented, no step flow | Simple flow: approval, bank TT request, payment confirmation, shipment follow-up, tagged [Proposed] | `TT_SIMPLE_FLOW: true` |
| GAP-5 | COC list: "depending on item type (e.g., refrigerators and chest freezers)" | Configurable per product category; on for refrigerators and freezers | `COC_CATEGORIES: ['Refrigerator', 'Chest Freezer']` |
| GAP-6 | "Margin request" undefined | Capture request letter reference, supplier name, invoice value and status only | `MARGIN_MINIMAL: true` |
| GAP-7 | Who creates the Purchase Order number unclear | Reference field only | `PO_IS_REFERENCE: true` |
| GAP-8 | Exchange-rate source unspecified | Each document stores its own rate; no auto-conversion | `NO_AUTO_FX: true` |
| GAP-9 | Receiving/inspection/stock rules undocumented | Section 10 implemented as a labeled proposal | `INVENTORY_PROPOSED: true` |

## Additional flags

| ID | Gap | Default |
|---|---|---|
| GAP-10 | ~~SOP PDFs image-only~~ **Resolved:** full transcriptions now provided (`import-sop.md`, `shipment-documents-transcription.md`). Step numbering verified: SOP sections 1-4 have 12/7/12/5 steps, matching the brief's §x.y tags. New field-level detail folded into the data model (CI terms block: Emirates NBD, FCA, CAD, origin China, road, Djibouti → Modjo/Comet; COO chamber fields; PL/TWB container rows, area code AA02, brand Midea). | resolved |
| GAP-11 | Permit discrepancy (a): the bank permit's own header ETB (6,443,729.36) and line ETB (6,444,613.82) differ by 884.46, implying a rate other than the insurance rate 162.4887. Not a brief error; real document. | Model as a seeded Warn discrepancy; no auto-conversion (GAP-8). |
| GAP-12 | Permit "Total Count of Items = 8" while it lists one commodity line. Brief calls it a discrepancy (b). | Seed as Warn discrepancy; treat permit coverage as line-scoped (line 6, USD 39,661.92). |
| GAP-13 | LC "1 day later" for the final LC: exact SLA timing per bank varies. | Waiting 1 day minimum, configurable. |
| GAP-14 | ~~15-day FX countdown start point~~ **Resolved:** starts at the bank's foreign currency allocation confirmation (WF 2.3); ESW registration must happen inside the window | resolved (user) |
| GAP-18 | ~~Approval with open Fail items~~ **Confirmed:** allowed with a recorded reason | `APPROVE_WITH_FAIL_REASON: true` |
| GAP-19 | Packing list and truck waybill write the carton total in words as "THREE HUNDRED TWENTY THREE" vs figure 432 (found in the transcription). | Seeded Warn discrepancy (d); candidate revision request under WF §5. |
| GAP-21 | LC application form (SOP §1.8): listed among permit-request attachments without conditioning on payment term. Brief was ambiguous. | Show in permit-request checklist for all orders; mark required for LC, optional/N/A for CAD/TT. `LC_APP_FORM_REQUIRED_FOR_LC_ONLY: true` (default: required for LC, optional for others). Confirm with the Operations Manager. |
| GAP-15 | E-commerce stock model unknown (standalone scaffold; no E-commerce project here). | Integration stays behind the mock `EcommerceSyncAdapter`; resolve when the module moves into the E-commerce repo. |
| GAP-16 | "Approved proforma" arrives from outside the module (no PR/PO modules). | Import Order starts at Draft with a "submit for approval" to Higher Management. |
| GAP-17 | Container deposit currency "implied birr". | ETB. |
| GAP-18 | Approval with open Fail items: brief allows with recorded reason [Proposed]. | Configurable `APPROVE_WITH_FAIL_REASON: true` (default on, per brief's [Proposed] tag). |

## Conflict checks (brief vs originals)

- Workflow document and brief Section 4 agree on the 15-day FX validity, payment terms and document list. No conflicts found so far beyond GAP-1.
- The permit PDF shows LPCO refs (WGB/26/7230/CS1, LPCO ID e61407cb64) and an approver (Solomon Tekletsadik, 14/10/2026) not in the brief. These are captured as optional fields; names not treated as role data.
- The insurance PDF shows the insured as "KIDANEMARIAM GEBREYESUS WOLDEYESUS & Wegagen Bank" (loss payee arrangement) and voyage China → Modjo Dry Port by road; the brief's summary matches. Real TIN (0000003556) and license numbers found in the PDFs are replaced with placeholders per the brief's instruction.

## Open questions

See the final report for the current list; resolved answers will be folded back into this file.
