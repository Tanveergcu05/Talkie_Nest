import type { ChatMessage } from '../types';

type Status = ChatMessage['status'];

const RANK: Partial<Record<NonNullable<Status>, number>> = { sent: 1, delivered: 2, seen: 3 };

/** Ticks only go forward: a late "delivered" must not undo "seen". */
export function laterStatus(before: Status, after: Status): Status {
  const [a, b] = [before && RANK[before], after && RANK[after]];
  if (a && b) return a > b ? before : after;
  if (before === 'seen') return before;
  return after || before;
}
