import dayjs from 'dayjs';

/** Source documents use DD/MM/YYYY. */
export function formatDate(iso: string | undefined): string {
  if (!iso) return '—';
  return dayjs(iso).format('DD/MM/YYYY');
}

export function formatDateTime(iso: string): string {
  return dayjs(iso).format('DD/MM/YYYY HH:mm');
}

export function daysUntil(iso: string | undefined, from: string): number | undefined {
  if (!iso) return undefined;
  return dayjs(iso).startOf('day').diff(dayjs(from).startOf('day'), 'day');
}
