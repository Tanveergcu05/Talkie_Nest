export const FEEDBACK_KINDS = ['Problem', 'Idea', 'Something else'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** Long mail links are cut or refused by some mail apps. */
export const FEEDBACK_MAX_LENGTH = 1000;

/** Link that opens the phone's mail app with the feedback already written. */
export function feedbackMailLink(
  to: string,
  feedback: { kind: FeedbackKind; text: string; talkieId: string; version: string; phone: string },
): string {
  const subject = `TalkieNest feedback: ${feedback.kind}`;
  const body = [
    feedback.text.trim().slice(0, FEEDBACK_MAX_LENGTH),
    '',
    '---',
    `Talkie ID: @${feedback.talkieId}`,
    `App version: ${feedback.version}`,
    `Phone: ${feedback.phone}`,
  ].join('\r\n');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
