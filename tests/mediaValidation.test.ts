import { describe, it, expect } from 'vitest';
import { detectMediaKind, validateMediaRef, MEDIA_LIMITS } from '../server/utils/mediaValidation.js';

describe('mediaValidation', () => {
  it('detects image data URIs', () => {
    expect(detectMediaKind('data:image/jpeg;base64,abc')).toBe('image');
    expect(detectMediaKind('data:image/png;base64,abc')).toBe('image');
  });

  it('detects video data URIs', () => {
    expect(detectMediaKind('data:video/mp4;base64,abc')).toBe('video');
    expect(detectMediaKind('data:video/quicktime;base64,abc')).toBe('video');
  });

  it('rejects wrong kind', () => {
    expect(() => validateMediaRef('data:image/jpeg;base64,x', 'video')).toThrow(/video/i);
    expect(() => validateMediaRef('data:video/mp4;base64,x', 'image')).toThrow(/image/i);
  });

  it('rejects oversized media', () => {
    const huge = `data:image/jpeg;base64,${'a'.repeat(MEDIA_LIMITS.imageMaxChars + 1)}`;
    expect(() => validateMediaRef(huge, 'image')).toThrow(/too large/i);
  });

  it('rejects unknown mime treated as the wrong kind', () => {
    expect(() => validateMediaRef('data:application/octet-stream;base64,x', 'image')).toThrow(/image/i);
  });

  it('rejects disallowed image mime types', () => {
    expect(() => validateMediaRef('data:image/svg+xml;base64,x', 'image')).toThrow(/Unsupported/i);
  });
});

describe('coin products', () => {
  it('maps known coin packages', async () => {
    const { getCoinsForProduct } = await import('../server/constants/products.js');
    expect(getCoinsForProduct('coins_500')).toBe(500);
    expect(getCoinsForProduct('coins_1200')).toBe(1200);
    expect(getCoinsForProduct('coins_3000')).toBe(3000);
  });
});
