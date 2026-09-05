import { describe, it, expect } from 'vitest';
import { safeErrorMessage, isLikelyClientError } from '../server/middleware/errors.js';

describe('safeErrorMessage', () => {
  it('uses the Error message when present', () => {
    expect(safeErrorMessage(new Error('Not enough coins'))).toBe('Not enough coins');
  });

  it('falls back for empty, null, and non-error values', () => {
    expect(safeErrorMessage(new Error(''), 'Request failed')).toBe('Request failed');
    expect(safeErrorMessage(null, 'Request failed')).toBe('Request failed');
    expect(safeErrorMessage('plain string', 'Request failed')).toBe('Request failed');
    expect(safeErrorMessage({ message: 'nope' })).toBe('Request failed');
  });
});

describe('isLikelyClientError', () => {
  it('classifies validation and auth copy as client errors', () => {
    expect(isLikelyClientError('Talkie ID is required')).toBe(true);
    expect(isLikelyClientError('Invalid password')).toBe(true);
    expect(isLikelyClientError('amount must be a whole number')).toBe(true);
    expect(isLikelyClientError('User not found')).toBe(true);
    expect(isLikelyClientError('Account restricted')).toBe(true);
  });

  it('does not treat generic server failures as client errors', () => {
    expect(isLikelyClientError('ECONNREFUSED redis')).toBe(false);
    expect(isLikelyClientError('Internal server error')).toBe(false);
    expect(isLikelyClientError('')).toBe(false);
  });
});
