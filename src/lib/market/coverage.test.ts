// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { CgPool, CgToken } from './coingecko';
import {
  buildCoverage,
  classify,
  divergenceBps,
  median,
  percentile,
  freshCohortNote,
  renderCoverageMarkdown,
  spanText,
} from './coverage';

const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const pool = (over: Partial<CgPool> = {}): CgPool => ({
  address: 'pool-a',
  name: 'AAA / SOL',
  dex: 'pump-fun',
  baseMint: 'mint-a',
  quoteMint: SOL,
  createdAt: '2026-12-11T14:00:00Z',
  basePriceUsd: 0.001,
  reserveUsd: 10_000,
  volume24hUsd: 50_000,
  fdvUsd: 1_000_000,
  ...over,
});

const token = (mint: string, over: Partial<CgToken> = {}): CgToken => ({
  mint,
  name: `Token ${mint}`,
  symbol: mint.toUpperCase(),
  priceUsd: 1,
  marketCapUsd: null,
  reserveUsd: null,
  volume24hUsd: null,
  coinId: null,
  ...over,
});

const build = (input: {
  pools: CgPool[];
  tokens?: CgToken[];
  feed?: [string, number][];
  pages?: number;
  now?: Date;
}) =>
  buildCoverage({
    pools: input.pools,
    tokens: new Map((input.tokens ?? []).map((t) => [t.mint, t])),
    feedPrices: new Map(input.feed ?? []),
    pages: input.pages ?? 1,
    now: input.now ?? new Date('2026-12-11T14:05:00Z'),
  });

describe('classification', () => {
  it('names the four classes', () => {
    expect(classify(1, 1)).toBe('both');
    expect(classify(1, null)).toBe('coingecko-only');
    expect(classify(null, 1)).toBe('market-only');
    expect(classify(null, null)).toBe('unpriced');
  });
});

describe('divergence', () => {
  it('is the gap against the CoinGecko price, in basis points', () => {
    expect(divergenceBps(1, 1)).toBe(0);
    expect(divergenceBps(1, 1.01)).toBe(100);
    expect(divergenceBps(2, 1)).toBe(5000);
  });

  it('never divides by a zero or unknown price', () => {
    expect(divergenceBps(0, 1)).toBeNull();
    expect(divergenceBps(null, 1)).toBeNull();
    expect(divergenceBps(1, null)).toBeNull();
  });
});

describe('percentiles', () => {
  it('takes the middle of an odd count and the mean of the pair in an even one', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('reads p90 without running past the last value', () => {
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(10);
    expect(percentile([], 90)).toBeNull();
  });
});

describe('buildCoverage', () => {
  it('counts each class and never double counts a mint with two pools', () => {
    const report = build({
      pools: [
        pool({ baseMint: 'deep', reserveUsd: 500 }),
        pool({ baseMint: 'deep', reserveUsd: 9_000, address: 'pool-deep' }),
        pool({ baseMint: 'cg-only' }),
        pool({ baseMint: 'feed-only' }),
        pool({ baseMint: 'nothing' }),
      ],
      tokens: [token('deep'), token('cg-only'), token('nothing', { priceUsd: null })],
      feed: [
        ['deep', 1],
        ['feed-only', 1],
      ],
    });
    expect(report.stats).toMatchObject({
      tokens: 4,
      both: 1,
      coingeckoOnly: 1,
      marketOnly: 1,
      unpriced: 1,
      coingeckoPriced: 2,
      feedPriced: 2,
    });
    expect(report.rows.find((r) => r.mint === 'deep')?.poolAddress).toBe('pool-deep');
  });

  it('leaves quote legs out of the cohort', () => {
    const report = build({
      pools: [pool({ baseMint: SOL }), pool({ baseMint: USDC }), pool({ baseMint: 'kept' })],
    });
    expect(report.rows.map((r) => r.mint)).toEqual(['kept']);
  });

  it('reports divergence only where both sides priced, and counts the wide ones', () => {
    const report = build({
      pools: [pool({ baseMint: 'a' }), pool({ baseMint: 'b' }), pool({ baseMint: 'c' })],
      tokens: [token('a'), token('b'), token('c')],
      feed: [
        ['a', 0.99],
        ['b', 1.5],
        ['c', 1],
      ],
    });
    const bps = report.rows.map((r) => r.divergenceBps).sort((x, y) => (x ?? 0) - (y ?? 0));
    expect(bps).toEqual([0, 100, 5000]);
    expect(report.stats.over100bps).toBe(1);
    expect(report.stats.medianDivergenceBps).toBe(100);
    expect(report.stats.p90DivergenceBps).toBe(5000);
  });

  it('totals the volume the existing feed cannot price', () => {
    const report = build({
      pools: [
        pool({ baseMint: 'blind', volume24hUsd: 40_000 }),
        pool({ baseMint: 'seen', volume24hUsd: 10_000 }),
      ],
      tokens: [token('blind'), token('seen')],
      feed: [['seen', 1]],
    });
    expect(report.stats.volume24hUsd).toBe(50_000);
    expect(report.stats.coingeckoOnlyVolumeUsd).toBe(40_000);
  });

  it('orders by liquidity, then by divergence', () => {
    const report = build({
      pools: [
        pool({ baseMint: 'thin', reserveUsd: 10 }),
        pool({ baseMint: 'deep', reserveUsd: 1_000 }),
        pool({ baseMint: 'deep2', reserveUsd: 1_000 }),
      ],
      tokens: [token('thin'), token('deep'), token('deep2')],
      feed: [
        ['deep', 1],
        ['deep2', 2],
      ],
    });
    expect(report.rows.map((r) => r.mint)).toEqual(['deep2', 'deep', 'thin']);
  });

  it('states the span the cohort covers instead of claiming a day', () => {
    const report = build({
      pools: [
        pool({ baseMint: 'a', createdAt: '2026-12-11T14:04:00Z' }),
        pool({ baseMint: 'b', createdAt: '2026-12-11T13:54:00Z' }),
      ],
      pages: 3,
    });
    expect(report.stats.pagesScanned).toBe(3);
    expect(report.stats.spanMinutes).toBe(10);
    expect(report.at).toBe('2026-12-11T14:05:00.000Z');
  });

  it('survives an empty read', () => {
    const report = build({ pools: [] });
    expect(report.rows).toEqual([]);
    expect(report.stats).toMatchObject({ tokens: 0, medianDivergenceBps: null, spanMinutes: null });
  });
});

describe('spanText', () => {
  it('says how long the cohort spans without the plural of one', () => {
    expect(spanText(null)).toBe('one read');
    expect(spanText(0)).toBe('under a minute');
    expect(spanText(1)).toBe('1 minute');
    expect(spanText(2)).toBe('2 minutes');
    expect(spanText(59)).toBe('59 minutes');
    expect(spanText(60)).toBe('1 h 0 min');
    expect(spanText(125)).toBe('2 h 5 min');
  });
});

describe('freshCohortNote', () => {
  it('explains a zero-coverage cohort instead of leaving 0 next to 100%', () => {
    const note = freshCohortNote(0);
    expect(note).toContain('too new to be listed');
    expect(note).toContain('swings');
  });

  it('says nothing when the feed priced anything at all', () => {
    expect(freshCohortNote(3)).toBeNull();
  });
});

describe('renderCoverageMarkdown', () => {
  const report = build({
    pools: [pool({ baseMint: 'long', volume24hUsd: 40_000 })],
    tokens: [token('long', { symbol: 'A|B[C]', name: 'Odd name' })],
  });

  it('leads with the headline, then the method and the attribution', () => {
    const md = renderCoverageMarkdown(report);
    expect(md.split('\n')[0]).toContain('Long tail coverage');
    expect(md).toContain('Data by CoinGecko');
    expect(md).toContain('https://www.coingecko.com/en/api');
    expect(md).toContain('https://fogless.xyz/long-tail');
    expect(md).toContain('Method');
  });

  it('escapes a symbol that would break a table cell or a link', () => {
    const md = renderCoverageMarkdown(report);
    expect(md).toContain('A\\|B\\[C\\]');
    expect(md).not.toContain('A|B[C]');
  });

  it('shows an em dash for a side that has no price', () => {
    expect(renderCoverageMarkdown(report)).toContain('—');
  });
});
