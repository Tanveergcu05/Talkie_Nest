export const formatNumber = (n: number): string => n.toLocaleString('en');

export const formatDate = (at: string): string => new Date(at).toLocaleString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [['day', 86_400], ['hour', 3600], ['minute', 60]];
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "5 minutes ago" for the last week, then the date. */
export function timeAgo(at: string): string {
  const seconds = (new Date(at).getTime() - Date.now()) / 1000;
  if (Math.abs(seconds) > 7 * 86_400) return formatDate(at);
  const step = STEPS.find(([, size]) => Math.abs(seconds) >= size);
  return step ? relative.format(Math.round(seconds / step[1]), step[0]) : 'just now';
}

export const errorText = (err: unknown): string => (err instanceof Error ? err.message : 'Something went wrong');
