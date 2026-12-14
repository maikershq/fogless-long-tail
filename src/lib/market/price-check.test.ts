// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CgToken } from './coingecko';
import type { TokenMeta } from './jupiter';
import { buildPriceCheck, judge, readPriceCheck, sentenceFor, sizeCheck } from './price-check';

const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const cg = (over: Partial<CgToken> = {}): CgToken => ({
  mint: MINT,
  name: 'USD Coin',
  symbol: 'USDC',
  priceUsd: 1,
  marketCapUsd: 8_500_000_000,
  reserveUsd: 290_790_958,
  volume24hUsd: 120_000_000,
  coinId: 'usd-coin',
  ...over,
});

const meta = (over: Partial<TokenMeta> = {}): TokenMeta => ({
  mint: MINT,
  symbol: 'USDC',
  name: 'USD Coin',
  icon: null,
  decimals: 6,
  usdPrice: 1,
  mcap: 8_500_000_000,
  fdv: null,
  liquidity: 290_000_000,
  holderCount: null,
  circSupply: null,
  totalSupply: null,
  organicScore: null,
  organicScoreLabel: null,
  isVerified: true,
  tags: [],
  priceChange24h: null,
  volume24h: 118_000_000,
  audit: {
    mintAuthorityDisabled: null,
    freezeAuthorityDisabled: null,
    topHoldersPercentage: null,
    devBalancePercentage: null,
  },
  website: null,
  twitter: null,
  createdAt: null,
  ...over,
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.COINGECKO_API_KEY;
});

describe('judge', () => {
  it('agrees inside 1%, disagrees to 10%, and calls anything beyond wide', () => {
    expect(judge(1, 1)).toBe('agree');
    expect(judge(1, 1.005)).toBe('agree');
    expect(judge(1, 1.05)).toBe('disagree');
    expect(judge(1, 1.2)).toBe('wide');
  });

  it('names the single-source and unpriced cases', () => {
    expect(judge(1, null)).toBe('one-source');
    expect(judge(null, 1)).toBe('one-source');
    expect(judge(null, null)).toBe('unpriced');
    expect(judge(0, 0)).toBe('unpriced');
  });
});

describe('buildPriceCheck', () => {
  it('prefers the CoinGecko figures and states the gap', () => {
    const check = buildPriceCheck({ mint: MINT, token: cg(), meta: meta() });
    expect(check).toMatchObject({
      symbol: 'USDC',
      coingeckoUsd: 1,
      feedUsd: 1,
      divergenceBps: 0,
      verdict: 'agree',
      liquidityUsd: 290_790_958,
    });
    expect(check.sentence).toContain('Both sources price USDC the same');
  });

  it('falls back to the feed for a token CoinGecko does not price', () => {
    const check = buildPriceCheck({ mint: MINT, token: null, meta: meta({ usdPrice: 0.42 }) });
    expect(check.verdict).toBe('one-source');
    expect(check.symbol).toBe('USDC');
    expect(check.sentence).toContain('Only the market feed');
  });

  it('says so when neither source prices the mint, and still names it', () => {
    const check = buildPriceCheck({ mint: MINT, token: null, meta: null });
    expect(check.verdict).toBe('unpriced');
    expect(check.symbol).toBe('EPjF…Dt1v');
    expect(check.sentence).toContain('Neither source prices');
  });
});

describe('sentenceFor', () => {
  it('never advises a trade', () => {
    for (const coingeckoUsd of [1, 1.05, 1.2, null]) {
      const check = buildPriceCheck({ mint: MINT, token: cg({ priceUsd: coingeckoUsd }), meta: meta() });
      expect(check.sentence.toLowerCase()).not.toMatch(/buy|sell|long|short|opportunit/);
    }
  });

  it('prints a fraction of a cent without rounding it to zero', () => {
    const base = {
      ...buildPriceCheck({ mint: MINT, token: cg({ priceUsd: 0.0000015 }), meta: meta({ usdPrice: null }) }),
      verdict: 'one-source' as const,
    };
    expect(sentenceFor(base)).toContain('$0.0000015');
  });
});

describe('readPriceCheck', () => {
  it('reads both sources for the mint in one check', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    const fetcher = vi.fn(async (url: string) => {
      const body = String(url).includes('/onchain/networks/solana/tokens/multi/')
        ? {
            data: [
              {
                id: `solana_${MINT}`,
                attributes: {
                  address: MINT,
                  symbol: 'USDC',
                  name: 'USD Coin',
                  price_usd: '0.999',
                  total_reserve_in_usd: '290000000',
                },
              },
            ],
          }
        : [
            {
              id: MINT,
              symbol: 'USDC',
              name: 'USD Coin',
              decimals: 6,
              usdPrice: 1,
              liquidity: 289000000,
            },
          ];
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    });
    const check = await readPriceCheck(MINT, fetcher as unknown as typeof fetch);
    expect(check.coingeckoUsd).toBe(0.999);
    expect(check.feedUsd).toBe(1);
    expect(check.verdict).toBe('agree');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('still answers when CoinGecko is not configured', async () => {
    // A mint no other test touched: both market caches outlive a test.
    const fresh = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
    const fetcher = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => [{ id: fresh, symbol: 'FRESH', usdPrice: 1, decimals: 6 }],
    })) as unknown as typeof fetch;
    const check = await readPriceCheck(fresh, fetcher);
    expect(check.coingeckoUsd).toBeNull();
    expect(check.feedUsd).toBe(1);
    expect(check.verdict).toBe('one-source');
  });
});

describe('sizeCheck', () => {
  it('calls depth up to 1% of the reserve', () => {
    const check = sizeCheck(10_000, 4_000_000);
    expect(check).toMatchObject({ sharePct: 0.25, band: 'deep' });
    expect(check.sentence).toContain('$10,000');
    expect(check.sentence).toContain('Depth is not the constraint');
  });

  it('warns between 1% and 5%, and hard above it', () => {
    expect(sizeCheck(10_000, 400_000).band).toBe('notable');
    expect(sizeCheck(10_000, 100_000).band).toBe('thin');
    expect(sizeCheck(10_000, 100_000).sentence).toContain('moves the price hard');
  });

  it('says it cannot judge depth without a reserve', () => {
    const check = sizeCheck(10_000, null);
    expect(check).toMatchObject({ sharePct: null, band: 'unknown' });
    expect(check.sentence).toContain('cannot be judged');
  });

  it('rounds the order to whole dollars and never advises', () => {
    const check = sizeCheck(9_999.6, 1_000_000);
    expect(check.sizeUsd).toBe(10_000);
    expect(check.sentence.toLowerCase()).not.toMatch(/buy|sell|should|opportunit/);
  });
});
