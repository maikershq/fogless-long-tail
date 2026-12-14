import { buildCoverage, type CoverageReport } from './coverage';
import { getNewPools, getTokenCoverage } from './coingecko';
import { getTokenMetas } from './jupiter';

/**
 * One live coverage read: the newest pools from CoinGecko, its price for every mint in that cohort, and the
 * price the existing Jupiter feed has for the same mints. Spec: docs/specs/01a265902814761b-long-tail-coverage.md
 */
export async function readCoverage({
  pages,
  now = new Date(),
  fetcher = fetch,
}: {
  pages: number;
  now?: Date;
  fetcher?: typeof fetch;
}): Promise<CoverageReport> {
  const pools = await getNewPools(pages, fetcher);
  const mints = [
    ...new Set(pools.map((pool) => pool.baseMint).filter((mint): mint is string => mint !== null)),
  ];
  if (mints.length === 0)
    return buildCoverage({ pools, tokens: new Map(), feedPrices: new Map(), pages, now });
  const [tokens, metas] = await Promise.all([
    getTokenCoverage(mints, fetcher),
    getTokenMetas(mints, fetcher),
  ]);
  const feedPrices = new Map<string, number>();
  for (const [mint, meta] of metas) {
    if (meta?.usdPrice) feedPrices.set(mint, meta.usdPrice);
  }
  return buildCoverage({ pools, tokens, feedPrices, pages, now });
}
