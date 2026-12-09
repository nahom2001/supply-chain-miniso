import React from 'react';
import { Tooltip } from 'antd';

import { C } from '../theme/tokens';

export const ABBREVIATIONS: Record<string, string> = {
  CAD: 'Cash Against Documents — the bank releases original documents against payment.',
  LC: 'Letter of Credit — the bank guarantees payment to the beneficiary.',
  TT: 'Telegraphic Transfer — advance payment (company cap USD 50,000).',
  CPO: 'Cheque Payment Order — prepared by Finance (container deposit, tax).',
  COC: 'Certificate of Conformity — required for some item types (e.g. refrigerators, chest freezers).',
  LPCO: 'License/Permit Control Officer reference on ESW-issued documents.',
  ESW: 'Electronic Single Window (esw.et) — the government trade portal.',
  ESL: 'Ethiopian Shipping Lines.',
  GRN: 'Goods Received Note — converts a delivered shipment into warehouse stock.',
  FX: 'Foreign exchange (bank allocation of foreign currency).',
};

/** Wraps an abbreviation so it shows its expansion on hover. */
export const Abbr: React.FC<{ k: keyof typeof ABBREVIATIONS | string; children?: React.ReactNode }> = ({
  k,
  children,
}) => (
  <Tooltip title={ABBREVIATIONS[k] ?? k}>
    <span style={{ borderBottom: `1px dotted ${C.muted}`, cursor: 'help' }}>{children ?? k}</span>
  </Tooltip>
);
