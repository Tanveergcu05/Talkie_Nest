import { describe, expect, it } from 'vitest';
import { hasAbuse, isChildAbuse, maskAbuse } from '../server/utils/contentModeration.js';

describe('maskAbuse', () => {
  it('hides abusive words and keeps the rest', () => {
    expect(maskAbuse('you are a bitch ok')).toBe('you are a b**** ok');
    expect(maskAbuse('Madarchod!')).toBe('M********!');
  });

  it.each(['FUCK', 'fuuuuck', 'f.u.c.k', 'b1tch', 'chut1ya', 'a$$hole', 'fuckkkk'])('finds %s', (word) => {
    expect(hasAbuse(word)).toBe(true);
  });

  // Everyday English and Roman Urdu that looks similar.
  it.each([
    'kal chuttiya hain', 'chuttiyan shuru', 'chod do yaar', 'chhoot mil gayi', 'choti behen', 'Scunthorpe', 'cocktail',
    'class assignment', 'grandi', 'gandum', 'Dickens', 'randiya', 'landlord', 'shit happens', 'kya haal hai',
  ])('leaves "%s" alone', (text) => {
    expect(maskAbuse(text)).toBe(text);
  });

  it('stays fast on hostile input', () => {
    const started = Date.now();
    maskAbuse('chooooooooooooooooooooooooooo'.repeat(100));
    maskAbuse('o'.repeat(4000));
    maskAbuse('ch' + 'o'.repeat(4000));
    expect(Date.now() - started).toBeLessThan(500);
  });
});

describe('isChildAbuse', () => {
  it('finds requests for such content', () => {
    expect(isChildAbuse('send child porn')).toBe(true);
    expect(isChildAbuse('cp links?')).toBe(true);
  });
  it('leaves family talk alone', () => {
    for (const t of ['my kids are at school', 'bachon ka school', 'child specialist doctor', 'meri bachi 5 saal ki hai']) {
      expect(isChildAbuse(t)).toBe(false);
    }
  });
});
