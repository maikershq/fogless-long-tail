import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader, Shell } from '@/components/layout/Shell';
import { PriceCheckPrompt, PriceCheckView } from '@/components/long-tail/PriceCheckView';
import { Panel } from '@/components/ui/Panel';
import { searchTokens } from '@/lib/market/jupiter';
import { readPriceCheck, sizeCheck, type PriceCheck } from '@/lib/market/price-check';
import { pageMetadata } from '@/lib/seo';
import { isAddress } from '@/lib/solana/base58';
import { explainFailure } from '@/lib/source';

export const metadata: Metadata = pageMetadata({
  title: 'Price check',
  description:
    'One token priced by two independent sources: CoinGecko and the market feed Fogless reads, with the gap between them.',
  path: '/price-check',
});

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ mint?: string; size?: string }> };

/** A mint of a $SYMBOL typed by a visitor, resolved through the feed. */
async function resolveMint(query: string): Promise<string | null> {
  if (isAddress(query)) return query;
  const clean = query.replace(/^\$/, '').trim();
  if (!clean) return null;
  const found = await searchTokens(clean).catch(() => []);
  return found[0]?.mint ?? null;
}

/** One token, two prices. Spec: docs/specs/01a265902814761b-long-tail-coverage.md */
const MAX_SIZE_USD = 1_000_000_000;

/** An order size in whole dollars, or null when it is absent or not a sane positive number. */
function sizeOf(raw: string | undefined): number | null {
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 && value <= MAX_SIZE_USD ? Math.round(value) : null;
}

export default async function PriceCheckPage({ searchParams }: Props) {
  const { mint, size } = await searchParams;
  const query = (mint ?? '').trim();
  const sizeUsd = sizeOf(size);
  let check: PriceCheck | null = null;
  let error: string | undefined;

  if (query) {
    const resolved = await resolveMint(query);
    if (!resolved) {
      error = `No token matched “${query}”. Paste a mint address, or a symbol like $BONK.`;
    } else {
      try {
        check = await readPriceCheck(resolved);
      } catch (failure) {
        error = explainFailure(failure);
      }
    }
  }

  return (
    <Shell>
      <PageHeader kind="Intel" title="Price check">
        <span className="text-xs text-ash">
          Two independent sources, one answer. Every number says where it came from.
        </span>
      </PageHeader>

      <Panel title="Check a token" bodyClassName="p-3">
        <form action="/price-check" method="get" className="flex min-w-0 items-center gap-2">
          <input
            name="mint"
            defaultValue={query}
            placeholder="Mint address or $SYMBOL"
            aria-label="Token mint or symbol"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 border border-hairline bg-coal px-3 py-2 text-sm text-cream outline-none placeholder:text-ash/80 focus:border-gold"
          />
          <input
            name="size"
            type="number"
            min="1"
            step="1000"
            inputMode="numeric"
            defaultValue={sizeUsd ?? ''}
            placeholder="Order size in USD"
            aria-label="Order size in USD, optional"
            className="hidden w-40 shrink-0 border border-hairline bg-coal px-3 py-2 text-sm text-cream outline-none placeholder:text-ash/80 focus:border-gold sm:block"
          />
          <button
            type="submit"
            className="label shrink-0 rounded-full bg-gold px-3 py-2 text-[10px] text-ink transition-opacity hover:opacity-90"
          >
            Check
          </button>
        </form>
      </Panel>

      <div className="mt-6">
        {check ? (
          <PriceCheckView
            check={check}
            size={sizeUsd === null ? null : sizeCheck(sizeUsd, check.liquidityUsd)}
          />
        ) : (
          <PriceCheckPrompt query={query || undefined} error={error} />
        )}
      </div>

      <p className="mt-6 max-w-prose text-xs text-ash">
        The same check is an agent tool: <code className="text-cream">price_check</code> over MCP at{' '}
        <Link href="/mcp" className="text-gold">
          /mcp
        </Link>
        , no key needed to try it . What the whole market looks like is on{' '}
        <Link href="/long-tail" className="text-gold">
          long tail coverage
        </Link>
        .
      </p>
    </Shell>
  );
}
