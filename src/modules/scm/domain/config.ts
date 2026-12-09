/**
 * Single place for the "flag, don't decide" config (docs/scm/assumptions-and-gaps.md).
 * Change a default here, nowhere else.
 */
export const SCM_CONFIG = {
  /** GAP-1 (resolved): insurance request allowed once the FX request is submitted (SOP §1.7). */
  INSURANCE_PARALLEL: true,
  /** GAP-2: three separate decision/execution roles. */
  ROLE_MODEL: 'three' as const,
  /** GAP-3: freight/deposit stages enabled for containerized shipments, skippable with a reason. */
  FREIGHT_FOR_CONTAINERIZED: true,
  /** GAP-4: simple TT flow (approval, bank TT request, payment confirmation). */
  TT_SIMPLE_FLOW: true,
  /** GAP-5: categories requiring a Certificate of Conformity. */
  COC_CATEGORIES: ['Refrigerator', 'Chest Freezer'] as string[],
  /** GAP-6: margin request captured as letter ref, supplier, invoice value, status only. */
  MARGIN_MINIMAL: true,
  /** GAP-7: Purchase Order number is a reference field. */
  PO_IS_REFERENCE: true,
  /** GAP-8: each document stores its own FX rate; no auto-conversion. */
  NO_AUTO_FX: true,
  /** GAP-18: management approval of verification allowed with open Fail items when a reason is recorded. */
  APPROVE_WITH_FAIL_REASON: true,
  /** Hard limit: TT advance payment cannot exceed USD 50,000. */
  TT_CAP_USD: 50_000,
  /** FX allocation window in days (WF 2.3). */
  FX_ALLOCATION_DAYS: 15,
  /** Days before FX expiry at which the warning appears. */
  FX_WARNING_DAYS: 3,
  /** LC/CAD validity follow-up cadence in days (WF 3). */
  VALIDITY_FOLLOWUP_DAYS: 15,
  /** Container deposit rates in ETB (SOP §3.3). */
  DEPOSIT_ETB: { '20FT': 100_000, '40FT': 200_000, '40HC': 200_000 } as Record<string, number>,
  /** LC validity in months (common). */
  LC_VALIDITY_MONTHS: 3,
  /** GAP-21: LC application form in permit request checklist: required for LC, optional/N-A for CAD and TT. */
  LC_APP_FORM_REQUIRED_FOR_LC_ONLY: true,
  /** GAP-20: max carton/qty variance tolerated before a Warn on the verification matrix. */
  QTY_VARIANCE_TOLERANCE: 0,
} as const;

/** All countdowns are driven from this single constant. */
export const DEMO_TODAY = '2026-10-20';
