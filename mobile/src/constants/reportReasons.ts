export type ReportReasonId =
  | 'spam'
  | 'harassment'
  | 'inappropriate'
  | 'fake'
  | 'underage'
  | 'other';

export type ReportReasonOption = {
  id: ReportReasonId;
  label: string;
};

/** Clear report reasons shown in chat — keep in sync with server allowlist. */
export const REPORT_REASONS: ReportReasonOption[] = [
  { id: 'spam', label: 'Spam or scam' },
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'inappropriate', label: 'Inappropriate or sexual content' },
  { id: 'fake', label: 'Fake profile or impersonation' },
  { id: 'underage', label: 'Appears underage' },
  { id: 'other', label: 'Other' },
];

export function labelForReportReason(id: ReportReasonId): string {
  return REPORT_REASONS.find((r) => r.id === id)?.label || 'Other';
}
