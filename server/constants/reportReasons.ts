/** Allowed report reasons — keep labels in sync with mobile/src/constants/reportReasons.ts */
export const REPORT_REASON_OPTIONS = [
  { id: 'spam', label: 'Spam or scam' },
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'inappropriate', label: 'Inappropriate or sexual content' },
  { id: 'fake', label: 'Fake profile or impersonation' },
  { id: 'underage', label: 'Appears underage' },
  { id: 'other', label: 'Other' },
] as const;

export type ReportReasonId = (typeof REPORT_REASON_OPTIONS)[number]['id'];

const byId = new Map<string, string>(REPORT_REASON_OPTIONS.map((r) => [r.id, r.label]));
const byLabel = new Map<string, string>(REPORT_REASON_OPTIONS.map((r) => [r.label.toLowerCase(), r.label]));

export function normalizeReportReason(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new Error('Please choose a report reason.');
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Please choose a report reason.');
  }
  if (trimmed.length > 500) {
    throw new Error('Report reason must be 500 characters or less');
  }
  const asId = byId.get(trimmed.toLowerCase());
  if (asId) return asId;
  const asLabel = byLabel.get(trimmed.toLowerCase());
  if (asLabel) return asLabel;
  throw new Error('Please choose a valid report reason.');
}

/** Human-readable label for admin UI (accepts id or already-stored label). */
export function labelForReportReason(raw: string | null | undefined): string {
  if (!raw) return 'No reason';
  const trimmed = raw.trim();
  return byId.get(trimmed.toLowerCase()) || byLabel.get(trimmed.toLowerCase()) || trimmed;
}
