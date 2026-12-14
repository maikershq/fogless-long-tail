import { SourceError } from '../source';
import { TtlCache } from '../ttl-cache';
import { cleanText } from '../format/untrusted';

/** Token metadata and market figures from the Jupiter public token API. All optional: unknown stays null. */
export interface TokenMeta {
  mint: string;
  symbol: string;
  name: string;
  icon: string | null;
  decimals: number;
  usdPrice: number | null;
  mcap: number | null;
  fdv: number | null;
  liquidity: number | null;
  holderCount: number | null;
  circSupply: number | null;
  totalSupply: number | null;
  organicScore: number | null;
  organicScoreLabel: string | null;
  isVerified: boolean;
  tags: string[];
  priceChange24h: number | null;
  volume24h: number | null;
  audit: {
    mintAuthorityDisabled: boolean | null;
    freezeAuthorityDisabled: boolean | null;
    topHoldersPercentage: number | null;
    devBalancePercentage: number | null;
  };
  website: string | null;
  twitter: string | null;
  createdAt: string | null;
}

const BASE = process.env.JUPITER_API_URL || 'https://lite-api.jup.ag';
const cache = new TtlCache<TokenMeta | null>(4000);
const searchCache = new TtlCache<TokenMeta[]>(300);
const TTL_MS = 60_000;

type Raw = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);

export function normalizeToken(raw: Raw): TokenMeta {
  const audit = (raw.audit ?? {}) as Raw;
  const stats = (raw.stats24h ?? {}) as Raw;
  const buy = num(stats.buyVolume) ?? 0;
  const sell = num(stats.sellVolume) ?? 0;
  return {
    mint: String(raw.id ?? ''),
    symbol: cleanText(raw.symbol, 32),
    name: cleanText(raw.name, 64),
    icon: str(raw.icon),
    decimals: num(raw.decimals) ?? 0,
    usdPrice: num(raw.usdPrice),
    mcap: num(raw.mcap),
    fdv: num(raw.fdv),
    liquidity: num(raw.liquidity),
    holderCount: num(raw.holderCount),
    circSupply: num(raw.circSupply),
    totalSupply: num(raw.totalSupply),
    organicScore: num(raw.organicScore),
    organicScoreLabel: str(raw.organicScoreLabel),
    isVerified: raw.isVerified === true,
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    priceChange24h: num(stats.priceChange),
    volume24h: buy + sell > 0 ? buy + sell : null,
    audit: {
      mintAuthorityDisabled: bool(audit.mintAuthorityDisabled),
      freezeAuthorityDisabled: bool(audit.freezeAuthorityDisabled),
      topHoldersPercentage: num(audit.topHoldersPercentage),
      devBalancePercentage: num(audit.devBalancePercentage),
    },
    website: str(raw.website),
    twitter: str(raw.twitter),
    createdAt: str(raw.createdAt),
  };
}

async function fetchJson(url: string, fetcher: typeof fetch): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new SourceError(
      'market',
      timeout ? 'timeout' : 'unavailable',
      `Jupiter request failed: ${String(error)}`,
    );
  }
  if (response.status === 429) throw new SourceError('market', 'rate_limited', 'Jupiter rate limited', 429);
  if (!response.ok)
    throw new SourceError('market', 'unavailable', `Jupiter answered ${response.status}`, response.status);
  return response.json();
}

/** Metadata for many mints, batched 100 per request, cached 60 s. Mints Jupiter does not know map to null. */
export async function getTokenMetas(
  mints: string[],
  fetcher: typeof fetch = fetch,
): Promise<Map<string, TokenMeta | null>> {
  const unique = [...new Set(mints.filter(Boolean))];
  const out = new Map<string, TokenMeta | null>();
  const missing: string[] = [];
  for (const mint of unique) {
    const hit = cache.get(mint);
    if (hit !== undefined) out.set(mint, hit);
    else missing.push(mint);
  }
  for (let i = 0; i < missing.length; i += 100) {
    const batch = missing.slice(i, i + 100);
    const body = await fetchJson(`${BASE}/tokens/v2/search?query=${batch.join(',')}`, fetcher);
    const found = new Map<string, TokenMeta>();
    for (const raw of Array.isArray(body) ? (body as Raw[]) : []) {
      const meta = normalizeToken(raw);
      if (meta.mint) found.set(meta.mint, meta);
    }
    for (const mint of batch) {
      const meta = found.get(mint) ?? null;
      cache.set(mint, meta, meta ? TTL_MS : TTL_MS * 5);
      out.set(mint, meta);
    }
  }
  return out;
}

export async function getTokenMeta(mint: string, fetcher: typeof fetch = fetch): Promise<TokenMeta | null> {
  return (await getTokenMetas([mint], fetcher)).get(mint) ?? null;
}

/** Search by symbol or name. Verified tokens and higher liquidity rank first. */
export async function searchTokens(query: string, fetcher: typeof fetch = fetch): Promise<TokenMeta[]> {
  const q = query.trim().replace(/^\$/, '');
  if (!q) return [];
  return searchCache.getOrLoad(q.toLowerCase(), TTL_MS, async () => {
    const body = await fetchJson(`${BASE}/tokens/v2/search?query=${encodeURIComponent(q)}`, fetcher);
    const metas = (Array.isArray(body) ? (body as Raw[]) : []).map(normalizeToken).filter((m) => m.mint);
    return rankSearch(metas, q);
  });
}

export function rankSearch(metas: TokenMeta[], query: string): TokenMeta[] {
  const q = query.toLowerCase();
  const score = (m: TokenMeta) =>
    (m.symbol.toLowerCase() === q ? 4 : 0) +
    (m.isVerified ? 3 : 0) +
    Math.log10((m.liquidity ?? 0) + 1) / 3 +
    (m.organicScore ?? 0) / 100;
  return [...metas].sort((a, b) => score(b) - score(a));
}
