import React from 'react';
import { money as fmtMoney, fxRate } from '../utils/format';

interface MoneyTextProps {
  value: number | undefined;
  currency?: 'USD' | 'ETB';
  /** Highlight the value (e.g. unshipped balance). */
  strong?: boolean;
}

/** Money with 2 decimals and an explicit currency label. */
const MoneyText: React.FC<MoneyTextProps> = ({ value, currency = 'USD', strong }) => (
  <span style={strong ? { fontWeight: 600 } : undefined}>{fmtMoney(value, currency)}</span>
);

export const RateText: React.FC<{ value: number }> = ({ value }) => <span>{fxRate(value)} ETB/USD</span>;

export default MoneyText;
