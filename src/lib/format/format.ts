const LAMPORTS_PER_SOL = 1_000_000_000;

/** Human amount: compact above a million, 2 decimals above 1, 4 significant digits below 1. */
export function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs === 0) return '0';
  // Pick the unit after rounding, so 999,995,000 reads 1B, never 1000M.
  for (const [size, unit] of [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
  ] as const) {
    // Below a million, whole numbers print in full; above, a value that rounds up takes the next unit.
    if (abs >= (unit === 'M' ? size : size * 0.999995)) {
      return `${sign}${trim((abs / size).toFixed(2))}${unit}`;
    }
  }
  if (abs >= 1000) return `${sign}${Math.round(abs).toLocaleString('en-US')}`;
  if (abs >= 1) return `${sign}${trim(abs.toFixed(2))}`;
  return `${sign}${trim(abs.toPrecision(4))}`;
}

export function formatSol(lamports: number): string {
  return formatAmount(lamports / LAMPORTS_PER_SOL);
}

/** Cut a label to `max` characters with an ellipsis, keeping a trailing "(note)" so "(bought)" and "(sold)" stay apart. */
export function fitLabel(text: string, max: number): string {
  if (text.length <= max) return text;
  const [, name, note] = /^(.+?)( \([^()]{1,12}\))$/.exec(text) ?? [];
  if (name && note && note.length < max - 4) {
    return `${name.slice(0, max - note.length - 1).trimEnd()}…${note}`;
  }
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Round an axis top up to 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times a power of ten. */
export function niceCeil(value: number): number {
  if (!(value > 0)) return 1;
  const mag = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * mag >= value - 1e-9) ?? 10;
  return step * mag;
}

const USD_UNITS: [number, string][] = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
];

/** USD with K, M, B or T units from $1,000 up (three significant digits), cents below. */
export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs === 0) return '$0';
  if (abs < 1) return `${sign}$${trim(abs.toPrecision(3))}`;
  // Round to cents first so $999.996 reads $1K, not $1000.00.
  if (Math.round(abs * 100) / 100 < 1000) return `${sign}$${abs.toFixed(2)}`;
  for (const [size, unit] of USD_UNITS) {
    if (abs >= size * 0.9995) {
      const n = abs / size;
      const digits = n >= 99.95 ? 0 : n >= 9.995 ? 1 : 2;
      return `${sign}$${trim(n.toFixed(digits))}${unit}`;
    }
  }
  return `${sign}$${abs.toFixed(2)}`;
}

/**
 * A percent, rounded to `digits`, with more digits when rounding would show a share that is not whole as
 * 0% or 100% (199 of 200 is 99.5%, never 100%).
 */
export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  let d = digits;
  const edge = (n: number) => n === 0 || n === 100;
  while (d < 4 && !edge(value) && edge(Number(value.toFixed(d)))) d++;
  if (!edge(value) && edge(Number(value.toFixed(d)))) return value < 50 ? '<0.0001%' : '>99.9999%';
  return `${trim(value.toFixed(d))}%`;
}

/**
 * A measured percent next to a claimed one: more digits when rounding would make them look equal, so 49.996%
 * never reads as 50% beside "under 50%".
 */
export function formatPercentVs(value: number, claimed: number, digits = 0): string {
  let d = digits;
  while (d < 4 && value !== claimed && Number(value.toFixed(d)) === Number(claimed.toFixed(d))) d++;
  return formatPercent(value, d);
}

export function formatInt(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

/** "3m ago", "2h ago", "4d ago"; absolute UTC date beyond 60 days. */
export function timeAgo(unixSeconds: number | null | undefined, now = Date.now()): string {
  if (!unixSeconds) return 'unknown time';
  const secs = Math.max(0, Math.round(now / 1000 - unixSeconds));
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86_400) return `${Math.floor(secs / 3600)}h ago`;
  if (secs < 86_400 * 60) return `${Math.floor(secs / 86_400)}d ago`;
  return formatUtcDate(unixSeconds);
}

/** Length of a window in plain words: "45 seconds", "60 minutes", "5 hours", "3 days". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 90) return s === 1 ? '1 second' : `${s} seconds`;
  if (s < 2 * 3600) return `${Math.round(s / 60)} minutes`;
  if (s < 2 * 86_400) return `${Math.round(s / 3600)} hours`;
  return `${Math.round(s / 86_400)} days`;
}

export function formatUtcDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}

export function formatUtc(unixSeconds: number): string {
  return `${new Date(unixSeconds * 1000).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

function trim(text: string): string {
  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}

/**
 * One character to stand in for a missing logo: the first letter or digit, else the first whole character.
 * Splits by code point, so an emoji is never cut in half (half a surrogate pair breaks hydration).
 */
export function monogram(text: string | null | undefined): string {
  const chars = [...(text ?? '')];
  const pick = chars.find((c) => /[\p{L}\p{N}]/u.test(c)) ?? chars[0];
  return pick ? pick.toUpperCase() : '?';
}
