// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  authHeaderFor,
  coingeckoConfigured,
  getNewPools,
  getTokenCoverage,
  mintFromId,
  normalizePool,
  normalizeToken,
} from './coingecko';
import { SourceError } from '../source';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

function pool(over: Record<string, unknown> = {}) {
  return {
    id: `solana_${USDC}`,
    type: 'pool',
    attributes: {
      address: 'D8w8L4HYvhNVyYYsnmWkzxDUbRGNTCj83wjzgiu285SS',
      name: 'AFC / SOL',
      pool_created_at: '2026-12-11T14:43:44Z',
      base_token_price_usd: '0.00000157479828',
      reserve_in_usd: '78405.2599',
      fdv_usd: '1575.967356',
      market_cap_usd: null,
      volume_usd: { h24: '3026006.96930836', h1: '60912.92' },
      ...(over as object),
    },
    relationships: {
      base_token: { data: { id: `solana_${USDC}`, type: 'token' } },
      quote_token: { data: { id: 'solana_So11111111111111111111111111111111111111112', type: 'token' } },
      dex: { data: { id: 'pump-fun', type: 'dex' } },
    },
  };
}

function tokenRaw(over: Record<string, unknown> = {}) {
  return {
    id: `solana_${USDC}`,
    type: 'token',
    attributes: {
      address: USDC,
      name: 'USD Coin',
      symbol: 'USDC',
      decimals: 6,
      coingecko_coin_id: 'usd-coin',
      price_usd: '0.9974130834',
      market_cap_usd: '8500000000',
      total_reserve_in_usd: '290790958.4514',
      volume_usd: { h24: '120000000' },
      ...(over as object),
    },
  };
}

const json = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body }) as unknown as Response;

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.COINGECKO_API_KEY;
  delete process.env.COINGECKO_API_BASE;
});

describe('coingecko configuration', () => {
  it('is not configured without a key', () => {
    vi.stubEnv('COINGECKO_API_KEY', '');
    expect(coingeckoConfigured()).toBe(false);
  });

  it('is configured with a key', () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    expect(coingeckoConfigured()).toBe(true);
  });

  it('sends the pro header to the pro host and the demo header elsewhere', () => {
    expect(authHeaderFor('https://pro-api.coingecko.com/api/v3')).toBe('x-cg-pro-api-key');
    expect(authHeaderFor('https://api.coingecko.com/api/v3')).toBe('x-cg-demo-api-key');
  });

  it('refuses to read without a key', async () => {
    const fetcher = vi.fn();
    await expect(getNewPools(1, fetcher as unknown as typeof fetch)).rejects.toMatchObject({
      name: 'SourceError',
      reason: 'invalid',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('normalizers', () => {
  it('reads a pool: base mint without the network prefix, deepest figures', () => {
    const parsed = normalizePool(pool());
    expect(parsed).toMatchObject({
      address: 'D8w8L4HYvhNVyYYsnmWkzxDUbRGNTCj83wjzgiu285SS',
      name: 'AFC / SOL',
      dex: 'pump-fun',
      baseMint: USDC,
      quoteMint: 'So11111111111111111111111111111111111111112',
      basePriceUsd: 0.00000157479828,
      reserveUsd: 78405.2599,
      volume24hUsd: 3026006.96930836,
      createdAt: '2026-12-11T14:43:44Z',
    });
  });

  it('keeps a pool with no base token but no mint', () => {
    const parsed = normalizePool(pool());
    expect(parsed).not.toBeNull();
    const blind = normalizePool({
      ...pool(),
      relationships: { base_token: { data: { id: '' } } },
    });
    expect(blind?.baseMint).toBeNull();
  });

  it('reads a token: price, symbol and coin id', () => {
    expect(normalizeToken(tokenRaw())).toMatchObject({
      mint: USDC,
      symbol: 'USDC',
      name: 'USD Coin',
      priceUsd: 0.9974130834,
      coinId: 'usd-coin',
      reserveUsd: 290790958.4514,
    });
  });

  it('treats a zero or non-numeric price as unknown, never as zero dollars', () => {
    expect(normalizeToken(tokenRaw({ price_usd: '0' }))?.priceUsd).toBeNull();
    expect(normalizeToken(tokenRaw({ price_usd: 'n/a' }))?.priceUsd).toBeNull();
  });

  it('strips the network prefix only when the prefix is solana', () => {
    expect(mintFromId('solana_ABC')).toBe('ABC');
    expect(mintFromId('ethereum_ABC')).toBeNull();
    expect(mintFromId('ABC')).toBeNull();
  });
});

describe('reads', () => {
  it('batches coverage reads 30 mints at a time', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    const mints = Array.from({ length: 61 }, (_, i) => `mint${i}`);
    const calls: string[] = [];
    const fetcher = vi.fn(async (url: string) => {
      calls.push(String(url));
      return json({ data: [] });
    });
    await getTokenCoverage(mints, fetcher as unknown as typeof fetch);
    expect(calls).toHaveLength(3);
  });

  it('maps 429 to a rate-limited source error', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    const fetcher = vi.fn(async () => json({ error: 'rate' }, 429));
    await expect(getNewPools(1, fetcher as unknown as typeof fetch)).rejects.toBeInstanceOf(SourceError);
    await expect(getNewPools(1, fetcher as unknown as typeof fetch)).rejects.toMatchObject({
      reason: 'rate_limited',
    });
  });

  it('maps 401 to an invalid source error without leaking the key', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-secret-value');
    const fetcher = vi.fn(async () => json({ error: 'bad key' }, 401));
    const failure = await getNewPools(1, fetcher as unknown as typeof fetch).catch((e) => e);
    expect(failure.reason).toBe('invalid');
    expect(String(failure.message)).not.toContain('CG-secret-value');
  });

  it('maps a timeout to a timeout source error', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    const fetcher = vi.fn(async () => {
      const error = new Error('timed out');
      error.name = 'TimeoutError';
      throw error;
    });
    await expect(getNewPools(1, fetcher as unknown as typeof fetch)).rejects.toMatchObject({
      reason: 'timeout',
    });
  });

  it('reads one page of pools and pages through the requested count', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    const fetcher = vi.fn(async () => json({ data: [pool(), pool()] }));
    const pools = await getNewPools(2, fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(pools).toHaveLength(4);
  });

  it('caches a page so two reads cost one call', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    // Asserted as "no new calls", because the page cache outlives a test in this file.
    const fetcher = vi.fn(async () => json({ data: [pool()] }));
    await getNewPools(5, fetcher as unknown as typeof fetch);
    const afterFirst = fetcher.mock.calls.length;
    await getNewPools(5, fetcher as unknown as typeof fetch);
    expect(afterFirst).toBeGreaterThan(0);
    expect(fetcher.mock.calls.length).toBe(afterFirst);
  });

  it('keeps the mints CoinGecko answers and leaves the rest out', async () => {
    vi.stubEnv('COINGECKO_API_KEY', 'CG-test');
    const fetcher = vi.fn(async () => json({ data: [tokenRaw()] }));
    const prices = await getTokenCoverage(['known', 'unknown'], fetcher as unknown as typeof fetch);
    expect(prices.get(USDC)?.priceUsd).toBe(0.9974130834);
    expect(prices.size).toBe(1);
  });
});
