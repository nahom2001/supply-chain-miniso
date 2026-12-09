# Status Machines

Config-driven state machines (single config object, consumed by a generic `can(transition)` helper). Every transition: (a) checks guards, (b) writes an activity-log entry, (c) fires a toast, (d) offers only valid next actions, (e) disabled actions explain why.

## 1. Order stage machine

| # | Stage | Enters from | Guard (documented rules) | Role(s) |
|---|---|---|---|---|
| 1 | Draft | create | - | Ops Mgr |
| 2 | Pending Management Approval | 1 | proforma header + ≥1 line complete | Ops Mgr |
| 3 | Approved | 2 | Higher Management approval recorded | Higher Mgmt |
| 4 | FX Requested | 3 | bank chosen by Import Manager; undertaking letters attached | Ops Mgr |
| 5 | Margin Requested (optional) | 4 | Import Manager decided margin needed; letter has supplier name + invoice value; FX approved first | Ops Mgr |
| 6 | FX Approved | 4 or 5 | bank approval reference + date recorded; starts the 15-day allocation window (GAP-14 resolved: from bank confirmation, not ESW registration) | Ops Mgr |
| 7 | FX Registered on ESW | 6 | ESW registration number; proforma, license copy, TIN copy attached; must fall inside the 15-day window | Ops Mgr |
| 8 | Insurance Requested | 4 | FX request submitted (parallel with FX approval — GAP-1 resolved per SOP §1.7: submitted while FX approval is pending) | Ops Mgr |
| 9 | Insurance Approved | 8 | approved policy attached | Ops Mgr |
| 10 | Permit Requested | 6, 9 | BOTH FX approved AND insurance approved (dual guard, WF 2.5 + SOP §1.8); proforma, undertaking forms, license, TIN (+ LC application if LC) attached | Ops Mgr |
| 11 | Permit Approved | 10 | permit number + authorized date recorded | Ops Mgr |
| 12 | CAD: Permit Sent to Supplier | 11 | CAD term (guard: permit approved) | Ops Mgr / Liaison |
| 12 | LC: Draft LC with Beneficiary | 11 | LC term; draft LC requested from bank | Ops Mgr |
| 13 | LC Corrections | 12 | beneficiary feedback recorded (corrections on the copy) | Ops Mgr |
| 14 | Final LC Issued | 13 | final LC received (1 day later per SOP) | Ops Mgr |
| 15 | LC Sent | 14 | final LC sent to beneficiary; original receipt confirmed | Ops Mgr |
| 16 | Awaiting Shipment | 11/12/15 | payment-term path resolved | Ops Mgr |
| 17 | Partially Shipped | 16 | ≥1 shipment created and confirmed | Ops Mgr |
| 18 | Fully Shipped | 16/17 | all lines fully shipped | Ops Mgr |
| 19 | Balance Cancellation Requested (optional) | 17 | shipped < proforma AND recorded supplier confirmation of no further shipment | Import Mgr |
| 20 | Closed | 18, or 19+full shipment settlement | close-out complete (Finance sign-off, NB registration, ESL refund handled) | Finance |
| S | Cancelled (side state) | any active stage | reason recorded; irreversible (Modal.confirm) | Higher Mgmt |

TT path (Proposed, GAP-4): after stage 3 → TT Approved (cap USD 50,000 hard validation) → Bank TT Requested → Payment Confirmed → merges into Awaiting Shipment.

Payment-term routing is data-driven: TT cap validation rejects a proforma whose total exceeds 50,000 under TT.

## 2. Shipment status machine

| Stage | Guard |
|---|---|
| Awaiting Draft Docs | shipment created (number, e.g. NLKM061026B; "as per proforma") |
| Draft Docs Under Review | supplier emailed drafts |
| Amendment Requested | review found issues; reasons recorded |
| Docs Finalized | supplier confirmed; originals dispatched with DHL number |
| Originals in Transit (DHL) | DHL number recorded |
| Originals at Bank | bank receipt confirmed |
| Verification Pending | all required documents present (CI, PL, COO, waybill by mode, COC if required) |
| Revision Requested | verification Fail; reasons recorded |
| Verification Approved | Higher Management approved; Fail items require a recorded reason if overridden [Proposed] |
| Settlement Decision Pending | Verification Approved; Import Manager decides timing |
| Settled | signed/stamped permit + bank settlement + originals collected |
| Freight Invoice Requested | original waybill (BL) sent to ESL |
| Freight Settled | freight invoice + settlement advice recorded |
| Container Deposit Paid | deposit CPO for all containers (20FT 100,000 / 40FT 200,000 ETB); only for containerized shipments (GAP-3) |
| Released by ESL | settlement receipt + stamped release agreement (2 release forms handled) |
| Handed to Transitor | all 10 package items checked; recipient signed the copy (hard guard) |
| Tax Quoted | transitor tax amount received (a day after handover) |
| Tax Paid | Finance tax CPO delivered |
| In Customs | daily updates logged |
| Awaiting Removal Instruction | customs cleared; COC items additionally need COC + Import Release Permit recorded (hard guard) |
| Removal Scheduled | Import Manager set removal date + warehouse; warehouse payment request/transfer recorded |
| Delivered to Warehouse | cargo at warehouse |
| Received (GRN) | delivery note signed by responsible person; GRN created [Proposed] |
| Finance Close-out | document set copy signed; NB registration; costs received |
| Deposit Refund Pending | interchanges (IN) + deposit cash sales original + original BL sent to ESL |
| Closed | ESL printout (deposit, demurrage, refund) received; original to Finance |

Non-containerized / air shipments: freight/deposit stages skippable with a recorded reason (GAP-3 default).

## 3. Side-state machines

- **FX allocation validity:** active → expiring soon (≤3 days left) → expired. Driven by the bank's FX approval date + 15 days (GAP-14 resolved) vs DEMO_TODAY; ESW registration must be recorded inside the window. Expired blocks the permit path and raises a Dashboard KPI.
- **LC/CAD permit validity:** valid → nearing expiry (≤15-day follow-up interval) → expired. LC validity 3 months from issue; permit valid-until date from the document (sample: 11/02/2027). A 15-day follow-up log with pending/overdue entries.
- **Document check status:** not_attached / draft / final / verified_pass / verified_warn / verified_fail.
- **Discrepancy:** open → revision_requested → resolved / accepted_with_reason.
- **Stock (Proposed):** in_transit → on_hand; held (awaiting COC/IRP or damage); available = on_hand − reserved − held.

## 4. Central guard registry

| Guard | Rule | Source |
|---|---|---|
| TT_CAP | TT total ≤ USD 50,000 | [WF §1] [Documented] |
| FX_15_DAY | 15-day allocation window starts at the bank's FX approval; ESW registration must occur inside it | [WF 2.3] [Documented] |
| INSURANCE_PARALLEL | Insurance request allowed once the FX request is submitted (SOP §1.7) | [SOP §1.7] [Documented; GAP-1 resolved] |
| PERMIT_DUAL_GATE | Permit request requires FX Approved AND Insurance Approved | [SOP §1.8; WF 2.5] [Documented] |
| PERMIT_COVERAGE | Shipment value must not exceed permit coverage; uncovered proforma lines shown as info-level warning on the Import File | [Proposed, user-confirmed] |
| CARTONS_IN_WORDS | Packing list and waybill carton totals in words ("THREE HUNDRED TWENTY THREE") checked against figures (432) | [Source docs, seeded] |
| CAD_PERMIT_SENT | CAD permit to supplier only after approval | [SOP §1.9] [Documented] |
| MGMT_APPROVAL | Proforma approval and document verification need Higher Management | [WF 1.1, 5] [Documented] |
| QTY_VARIANCE | Shipped qty may differ from proforma; flag when exceeding remaining balance | [WF 5.2] [Documented] |
| CANCELLATION | Balance cancellation requires shipped < proforma AND supplier confirmation recorded | [WF 6.1] [Documented] |
| COC_RELEASE | COC items need COC + Import Release Permit before release | [WF 8.1] [Documented] |
| TRANSITOR_10 | Handover complete only with all 10 package items | [SOP §3.6] [Documented] |
| DEPOSIT_RATES | 20FT 100,000 / 40FT 200,000 ETB | [SOP §3.3] [Documented] |
| APPROVAL_WITH_FAIL | [Proposed] management approval of verification allowed with open Fail items only when a reason is recorded | [Proposed] |
