import { describe, expect, it } from 'vitest';
import { onlineRange } from '../mobile/src/utils/onlineRange';

describe('number of people online', () => {
  it('is a range, never the exact number', () => {
    expect([0, 9, 10, 49, 50, 137, 2600, 14_000].map(onlineRange))
      .toEqual(['', '', '10+', '10+', '50+', '100+', '1,000+', '10,000+']);
  });
});
