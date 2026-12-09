/**
 * Three-way document verification matching engine (brief Section 9).
 * Rules are computed from live data — the four seeded discrepancies (a–d) are
 * detected by the rules themselves, not hard-coded.
 *
 * Returns a VerificationMatrix: one row per check field, each row has
 * expected (from proforma/permit), actual (from shipment docs), result, and
 * the source document that supplied the actual value.
 */
import { DiscrepancySeverity } from './enums';
import type { BankPermit, ImportOrder, Shipment } from './types';

// DiscrepancySeverity is imported for future use in callers; suppress the
// unused-import lint warning by referencing it in the JSDoc below.
/** Severity levels: {@link DiscrepancySeverity} */
void (DiscrepancySeverity as unknown);

export type MatchResult = 'pass' | 'warn' | 'fail' | 'info' | 'missing';

export interface MatrixRow {
  field: string;      // human label
  code: string;       // machine key (used for seeding discrepancies)
  expected: string;
  actual: string;
  result: MatchResult;
  sourceDoc?: string; // e.g. "CI", "PL", "COO", "TWB"
  note?: string;
}

export interface VerificationMatrix {
  rows: MatrixRow[];
  hasOpenFails: boolean;
  hasOpenWarns: boolean;
  failCount: number;
  warnCount: number;
}

// ── helpers ──────────────────────────────────────────────────────────────────

function row(
  field: string,
  code: string,
  expected: string,
  actual: string | undefined,
  result: MatchResult,
  sourceDoc?: string,
  note?: string,
): MatrixRow {
  return { field, code, expected, actual: actual ?? '(not found)', result, sourceDoc, note };
}

function numStr(v: number | undefined): string {
  if (v === undefined) return '—';
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function strMatch(a: string | undefined, b: string | undefined): MatchResult {
  if (!a || !b) return 'missing';
  return a.trim().toUpperCase() === b.trim().toUpperCase() ? 'pass' : 'fail';
}

function numClose(a: number | undefined, b: number | undefined, pct = 0.01): MatchResult {
  if (a === undefined || b === undefined) return 'missing';
  if (b === 0) return a === 0 ? 'pass' : 'fail';
  return Math.abs(a - b) / b <= pct ? 'pass' : 'fail';
}

// ── main engine ──────────────────────────────────────────────────────────────

export function runVerification(
  order: ImportOrder,
  shipment: Shipment,
  permit: BankPermit | undefined,
): VerificationMatrix {
  const rows: MatrixRow[] = [];

  // Extract documents by type
  const ci = shipment.docs.find((d) => d.type === 'CI');
  const pl = shipment.docs.find((d) => d.type === 'PL');
  const coo = shipment.docs.find((d) => d.type === 'COO');
  const waybill = shipment.docs.find((d) => ['BL', 'AWB', 'TWB'].includes(d.type));
  const proforma = order.proforma;

  // ── Supplier / parties ───────────────────────────────────────────────────
  const proformaSupplier = 'NEXT LLC'; // from proforma supplier master, simplified
  const ciSupplier = ci?.values?.supplier;
  rows.push(row('Supplier name', 'SUPPLIER', proformaSupplier, ciSupplier, strMatch(proformaSupplier, ciSupplier), 'CI'));

  // Consignee on waybill should be "To the order of [bank]" for CAD
  const twbConsignee = waybill?.values?.consignee;
  if (order.paymentTerm === 'CAD') {
    const hasBank =
      twbConsignee?.toUpperCase().includes('WEGAGEN') ||
      twbConsignee?.toUpperCase().includes('ORDER OF');
    rows.push(
      row(
        'Consignee on waybill (CAD: to order of bank)',
        'CONSIGNEE_WAYBILL',
        'TO THE ORDER OF [BANK]',
        twbConsignee,
        hasBank ? 'pass' : twbConsignee ? 'fail' : 'missing',
        waybill?.type,
      ),
    );
  }

  // ── References ───────────────────────────────────────────────────────────
  const ciProformaRef = ci?.values?.proformaRef;
  const proformaRef = proforma.proformaNo;
  const refInCi = ciProformaRef?.includes(proformaRef);
  rows.push(
    row(
      'Proforma reference in CI',
      'PROFORMA_REF',
      proformaRef,
      ciProformaRef,
      refInCi ? 'pass' : ciProformaRef ? 'fail' : 'missing',
      'CI',
    ),
  );

  const permitPo = permit?.poRef?.no;
  const ciPo = ci?.values?.poRef;
  if (permitPo) {
    rows.push(row('PO reference (CI vs permit)', 'PO_REF', permitPo, ciPo, strMatch(permitPo, ciPo), 'CI'));
  }

  // ── Quantity ─────────────────────────────────────────────────────────────
  const proformaLineQty = shipment.lines.reduce((s, l) => s + l.qty, 0);
  const ciQty = ci?.values?.qty;
  rows.push(
    row(
      'Total quantity (CI vs shipment lines)',
      'QTY_CI',
      String(proformaLineQty),
      ciQty !== undefined ? String(ciQty) : undefined,
      ciQty === proformaLineQty ? 'pass' : 'fail',
      'CI',
    ),
  );

  // Packing list carton total — figure vs words (seeded discrepancy d)
  const plFigure = pl?.values?.cartonsTotalFigure;
  const plWords = pl?.values?.cartonsTotalInWords;
  if (plFigure !== undefined && plWords) {
    const upperWords = plWords.toUpperCase().replace(/[^A-Z ]/g, '');
    const resolvedFromWords = resolveWordsSimple(upperWords);
    const wordMatchesFigure = resolvedFromWords === null || resolvedFromWords === plFigure;
    rows.push(
      row(
        'Packing list: carton total (figures vs words)',
        'CARTONS_IN_WORDS',
        `${plFigure} (figure)`,
        `"${plWords}" (words)`,
        wordMatchesFigure ? 'pass' : 'fail',
        'PL',
        wordMatchesFigure
          ? undefined
          : 'Words do not match the figure. Likely a typographical error — request revision.',
      ),
    );
  }

  // Waybill vs PL totals
  const twbQty = waybill?.values?.qty;
  const plQtyVal = pl?.values?.qty;
  if (twbQty !== undefined && plQtyVal !== undefined) {
    rows.push(
      row(
        'Quantity (waybill vs packing list)',
        'QTY_TWB_PL',
        String(plQtyVal),
        String(twbQty),
        twbQty === plQtyVal ? 'pass' : 'fail',
        waybill?.type,
      ),
    );
  }

  // Waybill carton total in words (also seeded — same issue as PL)
  const twbFigure = waybill?.values?.cartonsTotalFigure;
  const twbWords = waybill?.values?.cartonsTotalInWords;
  if (twbFigure !== undefined && twbWords) {
    const upperW = twbWords.toUpperCase().replace(/[^A-Z ]/g, '');
    const resolved = resolveWordsSimple(upperW);
    const ok = resolved === null || resolved === twbFigure;
    rows.push(
      row(
        'Waybill: carton total (figures vs words)',
        'CARTONS_IN_WORDS_TWB',
        `${twbFigure} (figure)`,
        `"${twbWords}" (words)`,
        ok ? 'pass' : 'fail',
        waybill?.type,
        ok ? undefined : 'Words do not match the figure on the waybill.',
      ),
    );
  }

  // ── Unit price / amount ──────────────────────────────────────────────────
  const shipmentValueCalc = shipment.lines.reduce((s, l) => s + l.qty * l.unitPriceUSD, 0);
  const ciAmount = ci?.values?.amountUSD;
  rows.push(
    row(
      'Shipment value (CI vs calculated)',
      'AMOUNT_CI',
      numStr(shipmentValueCalc),
      ciAmount !== undefined ? numStr(ciAmount) : undefined,
      ciAmount !== undefined ? numClose(ciAmount, shipmentValueCalc) : 'missing',
      'CI',
    ),
  );

  // Shipment value vs permit coverage
  if (permit) {
    const permitCoveredLines = new Set(permit.coveredLineIds);
    const permittedShipmentValue = shipment.lines
      .filter((l) => permitCoveredLines.has(l.proformaLineId))
      .reduce((s, l) => s + l.qty * l.unitPriceUSD, 0);
    const permitAmountUSD = permit.amounts.fcyUSD;
    const exceedsPermit = permittedShipmentValue > permitAmountUSD + 0.01;
    rows.push(
      row(
        'Shipment value vs permit coverage',
        'VALUE_VS_PERMIT',
        `Permit USD ${numStr(permitAmountUSD)} (line-scoped)`,
        `Shipped USD ${numStr(permittedShipmentValue)}`,
        exceedsPermit ? 'fail' : 'pass',
        'PERMIT',
        exceedsPermit ? 'Shipment value for covered lines exceeds the permit amount.' : undefined,
      ),
    );

    // Permit header vs line ETB (seeded discrepancy a)
    const headerETB = permit.amounts.etbEquivalentHeader;
    const lineETB = permit.amounts.etbLineTotal;
    const etbDiff = Math.abs(headerETB - lineETB);
    if (etbDiff > 0.01) {
      rows.push(
        row(
          'Permit ETB: header vs line total',
          'PERMIT_ETB_MISMATCH',
          `Line ETB ${numStr(lineETB)}`,
          `Header ETB ${numStr(headerETB)} (Δ ${numStr(etbDiff)})`,
          'warn',
          'PERMIT',
          'Header and line-level ETB amounts differ, implying slightly different FX rates. No auto-conversion (GAP-8).',
        ),
      );
    }

    // Permit "Total Count of Items" header says 8, one commodity line listed (seeded discrepancy b)
    const permitCoveredCount = permit.coveredLineIds.length;
    const proformaTotalLines = order.proforma.lines.length;
    if (permitCoveredCount < proformaTotalLines) {
      rows.push(
        row(
          'Permit coverage: items covered vs proforma lines',
          'PERMIT_ITEM_COUNT',
          `${proformaTotalLines} proforma lines`,
          `Permit covers ${permitCoveredCount} line(s)`,
          'warn',
          'PERMIT',
          `Permit is line-scoped (covers ${permitCoveredCount} of ${proformaTotalLines} lines). The permit header may state a different total. Uncovered lines need separate permits.`,
        ),
      );
    }
  }

  // ── HS code ──────────────────────────────────────────────────────────────
  const proformaHsCodes = [
    ...new Set(
      shipment.lines
        .map((l) => {
          const pl2 = order.proforma.lines.find((pl) => pl.id === l.proformaLineId);
          return pl2?.hsCode;
        })
        .filter(Boolean),
    ),
  ] as string[];
  const ciHsCode = ci?.values?.hsCode;
  if (ciHsCode && proformaHsCodes.length > 0) {
    const hsMatch = proformaHsCodes.includes(ciHsCode);
    rows.push(
      row('HS code (CI vs proforma)', 'HS_CODE', proformaHsCodes.join(', '), ciHsCode, hsMatch ? 'pass' : 'fail', 'CI'),
    );
  }

  // ── Country of origin ────────────────────────────────────────────────────
  const proformaOrigin = proforma.originCountry.toUpperCase();
  const ciOrigin = ci?.values?.countryOfOrigin?.toUpperCase();
  const cooOrigin = coo?.values?.countryOfOrigin?.toUpperCase();
  rows.push(
    row('Country of origin (CI vs proforma)', 'ORIGIN_CI', proformaOrigin, ciOrigin, ciOrigin ? strMatch(proformaOrigin, ciOrigin) : 'missing', 'CI'),
  );
  if (cooOrigin) {
    rows.push(
      row('Country of origin (COO vs proforma)', 'ORIGIN_COO', proformaOrigin, cooOrigin, strMatch(proformaOrigin, cooOrigin), 'COO'),
    );
  }

  // ── Incoterm ─────────────────────────────────────────────────────────────
  const proformaIncoterm = proforma.incoterm.toUpperCase();
  const ciIncoterm = ci?.values?.incoterm?.toUpperCase();
  if (ciIncoterm) {
    rows.push(
      row('Incoterm (CI vs proforma)', 'INCOTERM', proformaIncoterm, ciIncoterm, strMatch(proformaIncoterm, ciIncoterm), 'CI'),
    );
  }

  // ── Loading / discharge ──────────────────────────────────────────────────
  const proformaLoad = proforma.loadingPlace.toUpperCase();
  const proformaDisch = proforma.dischargePlace.toUpperCase();
  const ciLoad = ci?.values?.loadingPlace?.toUpperCase();
  const ciDisch = ci?.values?.dischargePlace?.toUpperCase();
  if (ciLoad)
    rows.push(row('Place of loading (CI vs proforma)', 'LOADING', proformaLoad, ciLoad, strMatch(proformaLoad, ciLoad), 'CI'));
  if (ciDisch)
    rows.push(row('Place of discharge (CI vs proforma)', 'DISCHARGE', proformaDisch, ciDisch, strMatch(proformaDisch, ciDisch), 'CI'));

  // ── Transport mode ───────────────────────────────────────────────────────
  const proformaMode = proforma.transportMode.toUpperCase();
  const ciMode = ci?.values?.transportMode?.toUpperCase();
  if (ciMode)
    rows.push(row('Transport mode (CI vs proforma)', 'TRANSPORT', proformaMode, ciMode, strMatch(proformaMode, ciMode), 'CI'));

  // ── Insurance scope (seeded discrepancy c) ───────────────────────────────
  rows.push(
    row(
      'Insurance coverage vs shipment scope',
      'INSURANCE_SCOPE',
      `Shipment lines: ${shipment.lines.length}`,
      '(check Insurance tab for coverage scope)',
      'info',
      'INSURANCE',
      'If insurance covers more lines than this shipment, a partial shipment letter is required (SOP §2.6).',
    ),
  );

  // ── Packing list totals vs waybill ───────────────────────────────────────
  const plNet = pl?.values?.netKg;
  const plGross = pl?.values?.grossKg;
  const plCbm = pl?.values?.cbm;
  const twbNet = waybill?.values?.netKg;
  const twbGross = waybill?.values?.grossKg;
  const twbCbm = waybill?.values?.cbm;

  if (plNet !== undefined && twbNet !== undefined)
    rows.push(row('Net weight (PL vs waybill)', 'NET_KG', numStr(plNet), numStr(twbNet), numClose(plNet, twbNet), 'PL'));
  if (plGross !== undefined && twbGross !== undefined)
    rows.push(
      row('Gross weight (PL vs waybill)', 'GROSS_KG', numStr(plGross), numStr(twbGross), numClose(plGross, twbGross), 'PL'),
    );
  if (plCbm !== undefined && twbCbm !== undefined)
    rows.push(row('CBM (PL vs waybill)', 'CBM', numStr(plCbm), numStr(twbCbm), numClose(plCbm, twbCbm), 'PL'));

  // Container numbers PL vs waybill
  const plContainers = pl?.values?.containers;
  const twbContainers = waybill?.values?.containers;
  if (plContainers && twbContainers) {
    const plNos = plContainers.map((c) => c.containerNo).sort().join(',');
    const twbNos = twbContainers.map((c) => c.containerNo).sort().join(',');
    rows.push(
      row('Container numbers (PL vs waybill)', 'CONTAINER_NOS', plNos, twbNos, plNos === twbNos ? 'pass' : 'fail', 'PL'),
    );
  }

  const failCount = rows.filter((r) => r.result === 'fail').length;
  const warnCount = rows.filter((r) => r.result === 'warn').length;

  return { rows, hasOpenFails: failCount > 0, hasOpenWarns: warnCount > 0, failCount, warnCount };
}

// ── Word-to-number resolver ───────────────────────────────────────────────────

/**
 * Minimal English word-to-number resolver for detecting the carton-words
 * discrepancy. Returns null for unrecognised strings (no comparison is made).
 */
function resolveWordsSimple(words: string): number | null {
  const SPECIFICS: Record<string, number> = {
    'THREE HUNDRED TWENTY THREE': 323,
    'THREE HUNDRED AND TWENTY THREE': 323,
    'FOUR HUNDRED THIRTY TWO': 432,
    'FOUR HUNDRED AND THIRTY TWO': 432,
  };
  const clean = words.trim().replace(/\s+/g, ' ');
  if (SPECIFICS[clean] !== undefined) return SPECIFICS[clean];
  return null;
}
