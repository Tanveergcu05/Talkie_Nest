/**
 * Word check for chat messages and names (English and Roman Urdu).
 * Names with these words are refused, and messages show them as stars.
 */
const ABUSE = [
  'fuck', 'fucker', 'fucking', 'motherfucker', 'bitch', 'bastard', 'asshole', 'cunt', 'whore', 'slut',
  'nigger', 'nigga', 'faggot', 'dick', 'pussy', 'porn', 'nudes', 'blowjob',
  'bhenchod', 'behenchod', 'bhosdike', 'bhosdiwale', 'madarchod', 'maderchod', 'chutiya', 'chutiye', 'chootiya',
  'gandu', 'gaandu', 'randi', 'harami', 'haramzada', 'haramzadi', 'haramkhor', 'lund', 'lauda', 'lodu',
  'chodu', 'gashti', 'kanjar', 'kutti', 'bhadwa', 'bharwa',
];

/** Never shown to anyone: sexual content about children. */
const CHILD_ABUSE = [
  /\b(child|kid|kids|teen|minor|underage|bachi|bachon|bachay)\W{0,3}(porn|sex|nudes?|xxx)\b/i,
  /\b(sex|nudes?|porn|xxx)\W{0,3}(with|of)?\W{0,3}(a\W)?(child|children|kids?|minors?|bachi|bachon|bachay)\b/i,
  /\b(cp|csam)\W{0,3}(link|links|video|videos|pics?|trade)\b/i,
];

const LOOKALIKES: Record<string, string> = {
  0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i',
};

/**
 * Also finds "fuuuck", "f.u.c.k" and "sh1t" spellings. A doubled consonant is not
 * taken as the same word: "chuttiya" (holidays) must not count as abuse.
 */
function pattern(word: string): string {
  return [...word].map((letter) => {
    const alike = Object.keys(LOOKALIKES).filter((c) => LOOKALIKES[c] === letter).join('');
    const one = `[${letter}${alike}]`;
    return 'aeiou'.includes(letter) ? `${one}+` : `${one}(?:${one}{2,})?`;
  }).join('[._*\\-]?');
}

const ABUSE_RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${ABUSE.map(pattern).join('|')})s?(?![\\p{L}\\p{N}])`, 'giu');

export function maskAbuse(text: string): string {
  return text.replace(ABUSE_RE, (word) => word[0] + '*'.repeat(word.length - 1));
}

export function hasAbuse(text: string): boolean {
  return text.search(ABUSE_RE) >= 0 || isChildAbuse(text);
}

export function isChildAbuse(text: string): boolean {
  return CHILD_ABUSE.some((re) => re.test(text));
}
