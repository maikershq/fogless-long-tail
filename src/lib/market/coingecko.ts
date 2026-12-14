import { SourceError } from '../source';
import { TtlCache } from '../ttl-cache';
import { cleanText } from '../format/untrusted';

/**
 * The CoinGecko onchain API: the second price source, and the only one that reads the newest pools.
 * Server-only; the key never reaches the browser. Spec: docs/specs/01a265902814761b-long-tail-coverage.md
 */

/** Where CoinGecko asks to be credited. Rendered next to every price this module returns. */
export const COINGECKO_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api';

/** Pool legs that are quote assets, not the long tail. A coverage table over them would say nothing. */
export const QUOTE_MINTS = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
]);

const DEFAULT_BASE = 'https://pro-api.coingecko.com/api/v3';
const POOLS_TTL_MS = 60_000;
const TOKENS_TTL_MS = 60_000;
const TIMEOUT_MS = 9000;
/** `/tokens/multi` takes 30 addresses per call. */
const MAX_MINTS = 30;

type Raw = Record<string, unknown>;

export interface CgPool {
  address: string;
  name: string;
  dex: string | null;
  baseMint: string | null;
  quoteMint: string | null;
  createdAt: string | null;
  basePriceUsd: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  fdvUsd: number | null;
}

export interface CgToken {
  mint: string;
  name: string;
  symbol: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  coinId: string | null;
}

const poolCache = new TtlCache<CgPool[]>(20);
const tokenCache = new TtlCache<CgToken[]>(200);

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/** A price: positive and finite, or unknown. Zero is never "free": it means the source had nothing. */
const price = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

const figure = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** `solana_<mint>` to `<mint>`. Anything on another network has no meaning here. */
export function mintFromId(id: unknown): string | null {
  const value = str(id);
  if (!value || !value.startsWith('solana_')) return null;
  const mint = value.slice('solana_'.length);
  return mint.length > 0 ? mint : null;
}

export function apiBase(env: Record<string, string | undefined> = process.env): string {
  return (env.COINGECKO_API_BASE || '').trim() || DEFAULT_BASE;
}

export function coingeckoConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean((env.COINGECKO_API_KEY || '').trim());
}

/** The pro host wants `x-cg-pro-api-key`; a demo key on `api.coingecko.com` wants `x-cg-demo-api-key`. */
export function authHeaderFor(base: string): string {
  return base.includes('pro-api') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
}

export function normalizePool(raw: Raw): CgPool | null {
  const attributes = (raw.attributes ?? {}) as Raw;
  const relationships = (raw.relationships ?? {}) as Raw;
  const base = (relationships.base_token ?? {}) as Raw;
  const quote = (relationships.quote_token ?? {}) as Raw;
  const dex = (relationships.dex ?? {}) as Raw;
  const address = str(attributes.address);
  if (!address) return null;
  const volume = (attributes.volume_usd ?? {}) as Raw;
  return {
    address,
    name: cleanText(attributes.name, 64) || cleanText(attributes.pool_name, 64) || address,
    dex: cleanText((dex.data as Raw | undefined)?.id, 32) || null,
    baseMint: mintFromId((base.data as Raw | undefined)?.id),
    quoteMint: mintFromId((quote.data as Raw | undefined)?.id),
    createdAt: str(attributes.pool_created_at),
    basePriceUsd: price(attributes.base_token_price_usd),
    reserveUsd: figure(attributes.reserve_in_usd),
    volume24hUsd: figure(volume.h24),
    fdvUsd: figure(attributes.fdv_usd),
  };
}

export function normalizeToken(raw: Raw): CgToken | null {
  const attributes = (raw.attributes ?? {}) as Raw;
  const mint = str(attributes.address) ?? mintFromId(raw.id);
  if (!mint) return null;
  const volume = (attributes.volume_usd ?? {}) as Raw;
  return {
    mint,
    name: cleanText(attributes.name, 64),
    symbol: cleanText(attributes.symbol, 32),
    priceUsd: price(attributes.price_usd),
    marketCapUsd: figure(attributes.market_cap_usd),
    reserveUsd: figure(attributes.total_reserve_in_usd),
    volume24hUsd: figure(volume.h24),
    coinId: cleanText(attributes.coingecko_coin_id, 64) || null,
  };
}

async function fetchJson(path: string, fetcher: typeof fetch): Promise<Raw> {
  const base = apiBase();
  const key = (process.env.COINGECKO_API_KEY || '').trim();
  if (!key) {
    throw new SourceError('market', 'invalid', 'The CoinGecko API key is not configured on this server.');
  }
  let response: Response;
  try {
    response = await fetcher(`${base}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
      headers: { accept: 'application/json', [authHeaderFor(base)]: key },
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new SourceError('market', timeout ? 'timeout' : 'unavailable', 'The CoinGecko request failed.');
  }
  if (response.status === 429) {
    throw new SourceError('market', 'rate_limited', 'CoinGecko is rate limiting this server.', 429);
  }
  if (response.status === 401 || response.status === 403) {
    throw new SourceError('market', 'invalid', 'CoinGecko refused the key on this server.', response.status);
  }
  if (response.status === 404) {
    throw new SourceError('market', 'not_found', 'CoinGecko has no record of that read.', 404);
  }
  if (!response.ok) {
    throw new SourceError('market', 'unavailable', `CoinGecko answered ${response.status}.`, response.status);
  }
  try {
    return (await response.json()) as Raw;
  } catch {
    throw new SourceError('market', 'unavailable', 'CoinGecko answered with something that is not JSON.');
  }
}

/** The newest Solana pools, one CoinGecko page (20 pools) at a time, cached 60 s per page. */
export async function getNewPools(pages: number, fetcher: typeof fetch = fetch): Promise<CgPool[]> {
  const wanted = Math.min(Math.max(Math.trunc(pages), 1), 5);
  const out: CgPool[] = [];
  for (let page = 1; page <= wanted; page += 1) {
    const parsed = await poolCache.getOrLoad(`pools:solana:${page}`, POOLS_TTL_MS, async () => {
      const body = await fetchJson(`/onchain/networks/new_pools?networks=solana&page=${page}`, fetcher);
      const rows = Array.isArray(body.data) ? (body.data as Raw[]) : [];
      return rows.map(normalizePool).filter((p): p is CgPool => p !== null);
    });
    out.push(...parsed);
  }
  return out;
}

/** Prices and market figures for up to 30 mints per call, cached 60 s per batch. */
export async function getTokenCoverage(
  mints: string[],
  fetcher: typeof fetch = fetch,
): Promise<Map<string, CgToken>> {
  const found = new Map<string, CgToken>();
  const unique = [...new Set(mints.filter(Boolean))];
  for (let i = 0; i < unique.length; i += MAX_MINTS) {
    const batch = unique.slice(i, i + MAX_MINTS);
    const parsed = await tokenCache.getOrLoad(`tokens:solana:${batch.join(',')}`, TOKENS_TTL_MS, async () => {
      const body = await fetchJson(`/onchain/networks/solana/tokens/multi/${batch.join(',')}`, fetcher);
      const rows = Array.isArray(body.data) ? (body.data as Raw[]) : [];
      return rows.map(normalizeToken).filter((t): t is CgToken => t !== null);
    });
    for (const token of parsed) found.set(token.mint, token);
  }
  return found;
}
