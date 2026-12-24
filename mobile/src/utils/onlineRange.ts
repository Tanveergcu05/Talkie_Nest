const STEPS = [10, 50, 100, 500, 1000, 5000, 10_000, 50_000, 100_000];

/** "10+", "100+" and so on, never the exact number. Empty below 10. */
export function onlineRange(count: number): string {
  const step = STEPS.filter((s) => count >= s).pop();
  return step ? `${step.toLocaleString('en-US')}+` : '';
}
