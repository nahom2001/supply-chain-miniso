type Currency = 'USD' | 'ETB';

export function money(value: number | undefined, currency: Currency = 'USD'): string {
  if (value === undefined) return '—';
  return `${currency === 'USD' ? 'USD ' : 'ETB '}${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** FX rates: 4 decimals. */
export function fxRate(value: number): string {
  return value.toFixed(4);
}

export function pct(value: number): string {
  return `${value}%`;
}

export function kg(value: number): string {
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })} kg`;
}

export function cbm(value: number): string {
  return `${value.toFixed(2)} CBM`;
}
