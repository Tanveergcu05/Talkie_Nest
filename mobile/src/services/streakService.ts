import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@talkienest_streak_';

export interface StreakInfo {
  count: number;
  lastDate: string;
  isNewToday: boolean;
}

function dateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dateKey(d);
}

export async function loadStreak(userId: string): Promise<StreakInfo> {
  try {
    const raw = await AsyncStorage.getItem(`${KEY_PREFIX}${userId}`);
    if (!raw) return { count: 0, lastDate: '', isNewToday: false };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { count: 0, lastDate: '', isNewToday: false };
    }
    const rec = parsed as { count?: unknown; lastDate?: unknown; isNewToday?: unknown };
    const count = Number(rec.count);
    return {
      count: Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0,
      lastDate: typeof rec.lastDate === 'string' ? rec.lastDate : '',
      isNewToday: !!rec.isNewToday,
    };
  } catch {
    return { count: 0, lastDate: '', isNewToday: false };
  }
}

/** Call once per app open — increments streak on consecutive daily visits. */
export async function recordDailyStreak(userId: string): Promise<StreakInfo> {
  const today = dateKey();
  const prev = await loadStreak(userId);

  if (prev.lastDate === today) {
    return { ...prev, isNewToday: false };
  }

  let count = 1;
  if (prev.lastDate === yesterdayKey()) {
    count = prev.count + 1;
  }

  const next: StreakInfo = { count, lastDate: today, isNewToday: true };
  await AsyncStorage.setItem(`${KEY_PREFIX}${userId}`, JSON.stringify(next));
  return next;
}

export function streakMessage(count: number): string {
  if (count <= 0) {
    return 'Open TalkieNest every day to start your streak. Come back tomorrow to begin!';
  }
  if (count === 1) {
    return 'Day 1 of your streak! Open the app again tomorrow to keep it going.';
  }
  return `You have a ${count}-day streak! Open TalkieNest every day to keep it alive. Miss a day and it resets to 1.`;
}
