import { SITE_URL } from '../site';
import { COINGECKO_ATTRIBUTION_URL, QUOTE_MINTS, type CgPool, type CgToken } from './coingecko';

/**
 * The long tail coverage study: which price sources can price Solana's newest tokens, and where they disagree.
 * Pure functions only, so the page, the JSON and the Markdown can never drift.
 * Spec: docs/specs/01a265902814761b-long-tail-coverage.md
 */

export type CoverageClass = 'both' | 'coingecko-only' | 'market-only' | 'unpriced';

export interface CoverageRow {
  mint: string;
  symbol: string;
  name: string;
  poolAddress: string;
  dex: string | null;
  poolCreatedAt: string | null;
  ageMinutes: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  coingeckoUsd: number | null;
  feedUsd: number | null;
  divergenceBps: number | null;
  pricedBy: CoverageClass;
}

export interface CoverageStats {
  tokens: number;
  both: number;
  coingeckoOnly: number;
  marketOnly: number;
  unpriced: number;
  coingeckoPriced: number;
  feedPriced: number;
  medianDivergenceBps: number | null;
  p90DivergenceBps: number | null;
  over100bps: number;
  volume24hUsd: number;
  coingeckoOnlyVolumeUsd: number;
  pagesScanned: number;
  spanMinutes: number | null;
}

export interface CoverageReport {
  at: string;
  stats: CoverageStats;
  rows: CoverageRow[];
}

export interface CoverageInput {
  pools: CgPool[];
  tokens: Map<string, CgToken>;
  feedPrices: Map<string, number>;
  pages: number;
  now: Date;
}

const CLASS_LABEL: Record<CoverageClass, string> = {
  both: 'both sources',
  'coingecko-only': 'CoinGecko only',
  'market-only': 'feed only',
  unpriced: 'no price',
};

/** Which of the two sources priced this token. A price of zero is never a price. */
export function classify(coingeckoUsd: number | null, feedUsd: number | null): CoverageClass {
  const hasCg = coingeckoUsd !== null && coingeckoUsd > 0;
  const hasFeed = feedUsd !== null && feedUsd > 0;
  if (hasCg && hasFeed) return 'both';
  if (hasCg) return 'coingecko-only';
  if (hasFeed) return 'market-only';
  return 'unpriced';
}

/** The gap between the two feeds as a share of the CoinGecko price, in basis points. Unknown unless both priced. */
export function divergenceBps(coingeckoUsd: number | null, feedUsd: number | null): number | null {
  if (coingeckoUsd === null || feedUsd === null || coingeckoUsd <= 0) return null;
  return Math.round((Math.abs(coingeckoUsd - feedUsd) / coingeckoUsd) * 10_000);
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  if (sorted.length % 2 === 1) return upper;
  return ((sorted[middle - 1] ?? 0) + upper) / 2;
}

/** Nearest-rank percentile on a sorted copy; an empty list has no percentile. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[rank] ?? null;
}

const sum = (values: (number | null)[]): number =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);

const minutesBetween = (from: string, to: Date): number | null => {
  const started = Date.parse(from);
  if (!Number.isFinite(started)) return null;
  return Math.max(0, Math.round((to.getTime() - started) / 60_000));
};

/** One row per token, keeping the deepest pool, so a token with several new pools is counted once. */
function deepen(pools: CgPool[]): CgPool[] {
  const deepest = new Map<string, CgPool>();
  for (const pool of pools) {
    if (!pool.baseMint || QUOTE_MINTS.has(pool.baseMint)) continue;
    const kept = deepest.get(pool.baseMint);
    if (!kept || (pool.reserveUsd ?? -1) > (kept.reserveUsd ?? -1)) deepest.set(pool.baseMint, pool);
  }
  return [...deepest.values()];
}

export function buildCoverage({ pools, tokens, feedPrices, pages, now }: CoverageInput): CoverageReport {
  const rows: CoverageRow[] = deepen(pools).map((pool) => {
    const token = tokens.get(pool.baseMint as string);
    const coingeckoUsd = token?.priceUsd ?? null;
    const feedUsd = feedPrices.get(pool.baseMint as string) ?? null;
    return {
      mint: pool.baseMint as string,
      symbol: token?.symbol || shortMint(pool.baseMint as string),
      name: token?.name || '',
      poolAddress: pool.address,
      dex: pool.dex,
      poolCreatedAt: pool.createdAt,
      ageMinutes: pool.createdAt ? minutesBetween(pool.createdAt, now) : null,
      liquidityUsd: pool.reserveUsd,
      volume24hUsd: pool.volume24hUsd,
      coingeckoUsd,
      feedUsd,
      divergenceBps: divergenceBps(coingeckoUsd, feedUsd),
      pricedBy: classify(coingeckoUsd, feedUsd),
    };
  });

  rows.sort(
    (a, b) =>
      (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1) ||
      (b.divergenceBps ?? -1) - (a.divergenceBps ?? -1) ||
      a.mint.localeCompare(b.mint),
  );

  const divergences = rows.map((row) => row.divergenceBps).filter((value): value is number => value !== null);
  const stamps = pools
    .map((pool) => (pool.createdAt ? Date.parse(pool.createdAt) : NaN))
    .filter((value) => Number.isFinite(value));

  const stats: CoverageStats = {
    tokens: rows.length,
    both: rows.filter((row) => row.pricedBy === 'both').length,
    coingeckoOnly: rows.filter((row) => row.pricedBy === 'coingecko-only').length,
    marketOnly: rows.filter((row) => row.pricedBy === 'market-only').length,
    unpriced: rows.filter((row) => row.pricedBy === 'unpriced').length,
    coingeckoPriced: rows.filter((row) => row.coingeckoUsd !== null).length,
    feedPriced: rows.filter((row) => row.feedUsd !== null).length,
    medianDivergenceBps: median(divergences),
    p90DivergenceBps: percentile(divergences, 90),
    over100bps: divergences.filter((value) => value > 100).length,
    volume24hUsd: sum(rows.map((row) => row.volume24hUsd)),
    coingeckoOnlyVolumeUsd: sum(
      rows.filter((row) => row.pricedBy === 'coingecko-only').map((row) => row.volume24hUsd),
    ),
    pagesScanned: pages,
    spanMinutes:
      stamps.length > 1
        ? Math.round((Math.max(...stamps) - Math.min(...stamps)) / 60_000)
        : stamps.length === 1
          ? 0
          : null,
  };

  return { at: now.toISOString(), stats, rows };
}

function shortMint(mint: string): string {
  return `${mint.slice(0, 4)}…${mint.slice(-4)}`;
}

const escapeCell = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\[/g, '\\[').replace(/\]/g, '\\]');

const usd = (value: number | null): string => {
  if (value === null) return '—';
  if (value >= 1) return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  return `$${value.toPrecision(3)}`;
};

const bps = (value: number | null): string => (value === null ? '—' : `${value} bps`);

const age = (value: number | null): string => {
  if (value === null) return '—';
  if (value < 60) return `${value} min`;
  return `${Math.floor(value / 60)} h ${value % 60} min`;
};

const share = (part: number, whole: number): string =>
  whole === 0 ? '—' : `${Math.round((part / whole) * 100)}%`;

/**
 * Why the whole cohort can be invisible to the second feed. A pool opened a minute ago is usually too new to be
 * listed there yet, so the same study swings from a majority priced by both to none at all; without this
 * sentence the page shows "0" next to "100% of the cohort" and reads like a broken read.
 */
export function freshCohortNote(feedPriced: number): string | null {
  if (feedPriced > 0) return null;
  return 'A pool opened a minute ago is usually too new to be listed there yet, which is why this share swings between most of the cohort and none of it depending on how fast pools opened when the study ran.';
}

/**
 * How long the newest pools took to open, in words. "1 minute" is written as a singular because the cohort is
 * often one minute wide: the newest pools turn over faster than most feeds can list them.
 */
export function spanText(minutes: number | null): string {
  if (minutes === null) return 'one read';
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  if (minutes === 0) return 'under a minute';
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

/** The study as Markdown: a headline, the numbers, the table, the method and the attribution. */
export function renderCoverageMarkdown(report: CoverageReport, siteUrl: string = SITE_URL): string {
  const { stats, rows } = report;
  const day = report.at.slice(0, 10);
  const hour = report.at.slice(11, 16);
  const span = spanText(stats.spanMinutes);
  const headline =
    stats.tokens === 0
      ? 'No pools came back for this cohort.'
      : `Of the ${stats.tokens} newest Solana tokens CoinGecko lists, the market feed Fogless already reads can price ${stats.feedPriced}. **${stats.coingeckoOnly} tokens carrying ${usd(stats.coingeckoOnlyVolumeUsd)} of 24h volume are priced by CoinGecko only**, ${share(stats.coingeckoOnly, stats.tokens)} of the cohort.`;

  const table = rows
    .slice(0, 25)
    .map(
      (row) =>
        `| ${escapeCell(row.symbol)} | ${age(row.ageMinutes)} | ${usd(row.liquidityUsd)} | ${usd(row.volume24hUsd)} | ${usd(row.coingeckoUsd)} | ${usd(row.feedUsd)} | ${bps(row.divergenceBps)} | ${CLASS_LABEL[row.pricedBy]} |`,
    )
    .join('\n');

  return [
    `# Long tail coverage — Solana's newest tokens, ${day} ${hour} UTC`,
    '',
    headline,
    '',
    `Cohort: the newest ${stats.tokens} tokens with a pool in ${stats.pagesScanned} CoinGecko ${stats.pagesScanned === 1 ? 'page' : 'pages'} of new Solana pools, spanning ${span}. A pool that is minutes old is not a market: read the divergence column as disagreement between two sources, not as an opportunity.`,
    '',
    '| Measure | Value |',
    '| ------- | ----- |',
    `| Tokens in the cohort | ${stats.tokens} |`,
    `| Priced by CoinGecko | ${stats.coingeckoPriced} (${share(stats.coingeckoPriced, stats.tokens)}) |`,
    `| Priced by the market feed | ${stats.feedPriced} (${share(stats.feedPriced, stats.tokens)}) |`,
    `| Priced by both | ${stats.both} |`,
    `| Priced by CoinGecko only | ${stats.coingeckoOnly} |`,
    `| Priced by the feed only | ${stats.marketOnly} |`,
    `| Priced by neither | ${stats.unpriced} |`,
    `| Median divergence | ${bps(stats.medianDivergenceBps)} |`,
    `| p90 divergence | ${bps(stats.p90DivergenceBps)} |`,
    `| Above 1% divergence | ${stats.over100bps} |`,
    `| 24h volume in the cohort | ${usd(stats.volume24hUsd)} |`,
    `| 24h volume CoinGecko alone can price | ${usd(stats.coingeckoOnlyVolumeUsd)} |`,
    '',
    '### The cohort',
    '',
    '| Token | Pool age | Liquidity | 24h volume | CoinGecko | Market feed | Divergence | Priced by |',
    '| ----- | -------- | --------- | ---------- | --------- | ----------- | ---------- | --------- |',
    table || '| — | — | — | — | — | — | — | — |',
    '',
    '### Method',
    '',
    '- The cohort is the newest Solana pools CoinGecko lists, deduped to one row per base token, keeping the deepest pool. Quote legs (SOL, USDC, USDT) are dropped.',
    '- A CoinGecko price is `price_usd` from `/onchain/networks/solana/tokens/multi`; the market feed price is the Jupiter token API, the same feed Fogless already reads.',
    '- Divergence is `|CoinGecko − feed| / CoinGecko`, in basis points, and only where both sides priced the token. A source with no price means "this source is blind to this token", not "this token is worthless".',
    "- The cohort is CoinGecko's own index, so its coverage of it is true by construction. The number that carries information is what the second feed can price, and how far the two disagree where they overlap.",
    '',
    `Data by CoinGecko (${COINGECKO_ATTRIBUTION_URL}). Generated live at ${siteUrl}/long-tail — read it there for the current cohort.`,
  ].join('\n');
}
