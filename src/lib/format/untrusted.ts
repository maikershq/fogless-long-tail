/**
 * Text anyone can set: token names and symbols, NFT and collection names, memos, and what market feeds pass
 * through from them. Cleaned once where it enters Fogless, so hidden characters never reach the page, the
 * AI prompt or a saved case file.
 */

/** Control, zero-width, direction-override and line/paragraph separator characters. */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const BREAKS = /[\t\n\r\v\f\u0085\u2028\u2029]+/g;

/**
 * Visible text only: line breaks become spaces, hidden characters go, runs of spaces collapse, and the
 * result is cut to `max` characters. Empty or non-string input gives ''.
 */
export function cleanText(value: unknown, max = 64): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(BREAKS, ' ').replace(HIDDEN, '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(text);
  return chars.length > max
    ? `${chars
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`
    : text;
}

/** Letters from other scripts that look like Latin capitals, and digits that pass for letters. */
const LOOKALIKE: Record<string, string> = {
  // Cyrillic
  А: 'A',
  В: 'B',
  Е: 'E',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  С: 'C',
  Т: 'T',
  Х: 'X',
  У: 'Y',
  Ү: 'Y',
  Ѕ: 'S',
  І: 'I',
  Ј: 'J',
  Ԛ: 'Q',
  Ԝ: 'W',
  // Greek
  Α: 'A',
  Β: 'B',
  Ε: 'E',
  Ζ: 'Z',
  Η: 'H',
  Ι: 'I',
  Κ: 'K',
  Μ: 'M',
  Ν: 'N',
  Ο: 'O',
  Ρ: 'P',
  Τ: 'T',
  Υ: 'Y',
  Χ: 'X',
  // Digits
  '0': 'O',
};

/**
 * What a symbol looks like on screen, for comparing it with famous tokens: visible text, compatibility
 * forms folded (full-width letters), upper case, look-alike letters mapped to Latin, no `$` or spaces.
 * "USDС" with a Cyrillic С and "USDC" with a zero-width space both read as "USDC".
 */
export function symbolSkeleton(value: unknown): string {
  const text = cleanText(value, 64).normalize('NFKC').toUpperCase().replace(/^\$/, '').replace(/\s+/g, '');
  return Array.from(text, (c) => LOOKALIKE[c] ?? c).join('');
}

/**
 * The same text made safe to drop into Markdown someone else will open: no line breaks, the characters that
 * open links, images, HTML, code or bold escaped, and web addresses defanged so they cannot become links.
 */
export function markdownText(value: unknown, max = 400): string {
  return cleanText(value, max)
    .replace(/[\\`*[\]<>]/g, (c) => `\\${c}`)
    .replace(/\b(h)(ttps?):\/\//gi, (_, h: string, rest: string) => `${h}xx${rest.slice(2)}[:]//`)
    .replace(/\bwww\./gi, 'www[.]');
}
