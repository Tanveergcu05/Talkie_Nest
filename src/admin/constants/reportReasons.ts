/** Keep in sync with server/constants/reportReasons.ts and mobile. */
const REPORT_REASON_LABELS: Record<string, string> = {
  spam: 'Spam or scam',
  harassment: 'Harassment or bullying',
  inappropriate: 'Inappropriate or sexual content',
  fake: 'Fake profile or impersonation',
  underage: 'Appears underage',
  child_safety: 'Child safety (message refused by the server)',
  other: 'Other',
};

export function labelForReportReason(raw: string | null | undefined): string {
  if (!raw) return 'No reason';
  const trimmed = raw.trim();
  const byId = REPORT_REASON_LABELS[trimmed.toLowerCase()];
  if (byId) return byId;
  const match = Object.values(REPORT_REASON_LABELS).find(
    (label) => label.toLowerCase() === trimmed.toLowerCase(),
  );
  return match || trimmed;
}
