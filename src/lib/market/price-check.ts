import { divergenceBps } from './coverage';
import { getTokenCoverage, type CgToken } from './coingecko';
import { getTokenMeta, getTokenMetas, type TokenMeta } from './jupiter';

/**
 * One token, two prices: the verdict a person or an agent needs before trusting a number.
 * Pure where it can be, one read where it cannot. Spec: docs/specs/01a265902814761b-long-tail-coverage.md
 */

export type PriceVerdict = 'agree' | 'disagree' | 'wide' | 'one-source' | 'unpriced';

export interface PriceCheck {
  mint: string;
  symbol: string;
  name: string;
  coingeckoUsd: number | null;
  feedUsd: number | null;
  divergenceBps: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  marketCapUsd: number | null;
  verdict: PriceVerdict;
  sentence: string;
}

/** Where the line sits: 1% is a rounding difference, 10% is two markets, above that something is wrong. */
const AGREE_BPS = 100;
const WIDE_BPS = 1000;

export function judge(coingeckoUsd: number | null, feedUsd: number | null): PriceVerdict {
  const hasCg = coingeckoUsd !== null && coingeckoUsd > 0;
  const hasFeed = feedUsd !== null && feedUsd > 0;
  if (!hasCg && !hasFeed) return 'unpriced';
  if (!hasCg || !hasFeed) return 'one-source';
  const bps = divergenceBps(coingeckoUsd, feedUsd) ?? 0;
  if (bps <= AGREE_BPS) return 'agree';
  if (bps <= WIDE_BPS) return 'disagree';
  return 'wide';
}

/** A price in plain dollars, small ones included. Shared with the Ask card. */
export const priceText = (value: number | null): string => {
  if (value === null) return 'unknown';
  if (value >= 1) return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  return `$${value.toPrecision(2)}`;
};

const percent = (bps: number | null): string => (bps === null ? 'unknown' : `${(bps / 100).toFixed(2)}%`);

/** The verdict in one sentence, built only from the numbers given. Never advice. */
export function sentenceFor(check: Omit<PriceCheck, 'sentence'>): string {
  const { symbol, coingeckoUsd, feedUsd, divergenceBps: bps } = check;
  switch (check.verdict) {
    case 'agree':
      return `Both sources price ${symbol} the same: CoinGecko ${priceText(coingeckoUsd)}, the market feed ${priceText(feedUsd)}, a ${percent(bps)} gap.`;
    case 'disagree':
      return `The two sources disagree on ${symbol}: CoinGecko ${priceText(coingeckoUsd)}, the market feed ${priceText(feedUsd)}, a ${percent(bps)} gap.`;
    case 'wide':
      return `The sources are far apart on ${symbol}: CoinGecko ${priceText(coingeckoUsd)}, the market feed ${priceText(feedUsd)}, a ${percent(bps)} gap. One of them is reading a pool that has moved.`;
    case 'one-source':
      return coingeckoUsd !== null
        ? `Only CoinGecko can price ${symbol} at ${priceText(coingeckoUsd)}; the market feed Fogless reads has no price for this mint.`
        : `Only the market feed can price ${symbol} at ${priceText(feedUsd)}; CoinGecko returns no price for this mint.`;
    default:
      return `Neither source prices ${symbol} right now, so any figure quoted for it is somebody's guess.`;
  }
}

export function buildPriceCheck({
  mint,
  token,
  meta,
}: {
  mint: string;
  token: CgToken | null;
  meta: TokenMeta | null;
}): PriceCheck {
  const coingeckoUsd = token?.priceUsd ?? null;
  const feedUsd = meta?.usdPrice ?? null;
  const base = {
    mint,
    symbol: token?.symbol || meta?.symbol || `${mint.slice(0, 4)}…${mint.slice(-4)}`,
    name: token?.name || meta?.name || '',
    coingeckoUsd,
    feedUsd,
    divergenceBps: divergenceBps(coingeckoUsd, feedUsd),
    liquidityUsd: token?.reserveUsd ?? meta?.liquidity ?? null,
    volume24hUsd: token?.volume24hUsd ?? meta?.volume24h ?? null,
    marketCapUsd: token?.marketCapUsd ?? meta?.mcap ?? null,
    verdict: judge(coingeckoUsd, feedUsd),
  };
  return { ...base, sentence: sentenceFor(base) };
}

/** Maximum mints in a single batched market check (matches CoinGecko /tokens/multi limit). */
export const MAX_BATCH_MINTS = 30;

/** One live check: CoinGecko's price for the mint, and the price the feed Fogless already reads has. */
export async function readPriceCheck(mint: string, fetcher: typeof fetch = fetch): Promise<PriceCheck> {
  const [tokens, meta] = await Promise.all([
    getTokenCoverage([mint], fetcher).catch(() => new Map<string, CgToken>()),
    getTokenMeta(mint, fetcher).catch(() => null),
  ]);
  return buildPriceCheck({ mint, token: tokens.get(mint) ?? null, meta });
}

/** Batched live check for up to 30 mints: at most one CoinGecko multi call and one Jupiter batch, zero RPC calls. */
export async function readPriceChecks(mints: string[], fetcher: typeof fetch = fetch): Promise<PriceCheck[]> {
  const unique = [...new Set(mints.filter(Boolean))].slice(0, MAX_BATCH_MINTS);
  if (unique.length === 0) return [];
  const [tokens, metas] = await Promise.all([
    getTokenCoverage(unique, fetcher).catch(() => new Map<string, CgToken>()),
    getTokenMetas(unique, fetcher).catch(() => new Map<string, TokenMeta | null>()),
  ]);
  return unique.map((mint) =>
    buildPriceCheck({ mint, token: tokens.get(mint) ?? null, meta: metas.get(mint) ?? null }),
  );
}

export type Depth = 'deep' | 'notable' | 'thin' | 'unknown';

export interface SizeCheck {
  sizeUsd: number;
  sharePct: number | null;
  band: Depth;
  sentence: string;
}

/**
 * What an order of this size means against the pool behind the price: under 1% of the reserve is depth,
 * 1 to 5% will move the price, above that the fill is the market. Pure arithmetic, never advice.
 */
export function sizeCheck(sizeUsd: number, liquidityUsd: number | null): SizeCheck {
  const size = Math.max(0, Math.round(sizeUsd));
  if (liquidityUsd === null || liquidityUsd <= 0) {
    return {
      sizeUsd: size,
      sharePct: null,
      band: 'unknown',
      sentence: `No pool reserve to size a ${priceText(size)} order against, so depth cannot be judged here.`,
    };
  }
  const share = (size / liquidityUsd) * 100;
  const rounded = Number(share.toFixed(2));
  const band: Depth = share <= 1 ? 'deep' : share <= 5 ? 'notable' : 'thin';
  const amount = `A ${priceText(size)} order is ${share < 0.01 ? '<0.01' : rounded.toFixed(2)}% of the pool's ${priceText(liquidityUsd)} reserve`;
  const sentence =
    band === 'deep'
      ? `${amount}. Depth is not the constraint at this size.`
      : band === 'notable'
        ? `${amount}: expect the price to move as it fills.`
        : `${amount}: a fill this size moves the price hard.`;
  return { sizeUsd: size, sharePct: rounded, band, sentence };
}
