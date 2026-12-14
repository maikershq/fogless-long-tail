import type { Metadata } from 'next';
import Link from 'next/link';
import { CoinGeckoAttribution } from '@/components/brand/CoinGeckoAttribution';
import { CoverageTable } from '@/components/long-tail/CoverageTable';
import { PageHeader, Shell } from '@/components/layout/Shell';
import { CopyButton } from '@/components/ui/Copy';
import { EmptyState, ErrorState, Panel, Stat } from '@/components/ui/Panel';
import { formatUsd } from '@/lib/format/format';
import { freshCohortNote, renderCoverageMarkdown, spanText } from '@/lib/market/coverage';
import { readCoverage } from '@/lib/market/coverage-read';
import { coingeckoConfigured } from '@/lib/market/coingecko';
import { pageMetadata } from '@/lib/seo';
import { explainFailure } from '@/lib/source';

export const metadata: Metadata = pageMetadata({
  title: 'Long tail coverage',
  description:
    "Which price sources can price Solana's newest tokens, and where they disagree, generated from CoinGecko and the live market feed.",
  path: '/long-tail',
});

export const dynamic = 'force-dynamic';

const DEFAULT_PAGES = 3;
const PAGE_CHOICES = [1, 2, 3, 4, 5];

type Props = { searchParams: Promise<{ pages?: string }> };

/** The long tail coverage study. Spec: docs/specs/01a265902814761b-long-tail-coverage.md */
export default async function CoveragePage({ searchParams }: Props) {
  const { pages } = await searchParams;
  const wanted = pages && PAGE_CHOICES.includes(Number(pages)) ? Number(pages) : DEFAULT_PAGES;

  if (!coingeckoConfigured()) {
    return (
      <Shell>
        <PageHeader kind="Intel" title="Long tail coverage" />
        <Panel title="The second price source is off">
          <EmptyState title="No coverage to read">
            This deployment has no CoinGecko API key, so Fogless cannot read the newest pools or price them.
            Every other surface still works.
          </EmptyState>
        </Panel>
      </Shell>
    );
  }

  let report;
  try {
    report = await readCoverage({ pages: wanted });
  } catch (error) {
    return (
      <Shell>
        <PageHeader kind="Intel" title="Long tail coverage" />
        <Panel title="The read failed">
          <ErrorState message={explainFailure(error)} />
        </Panel>
      </Shell>
    );
  }

  const { stats } = report;
  const markdown = renderCoverageMarkdown(report);
  const blindShare = stats.tokens === 0 ? 0 : Math.round((stats.coingeckoOnly / stats.tokens) * 100);

  return (
    <Shell>
      <PageHeader
        kind="Intel"
        title="Long tail coverage"
        actions={
          <nav aria-label="Cohort size" className="flex items-center gap-1">
            {PAGE_CHOICES.map((choice) => (
              <Link
                key={choice}
                href={`/long-tail?pages=${choice}`}
                aria-current={choice === wanted ? 'page' : undefined}
                className={
                  choice === wanted
                    ? 'label rounded-full bg-gold px-2.5 py-1 text-[10px] text-ink'
                    : 'label rounded-full border border-slate px-2.5 py-1 text-[10px] text-cream transition-colors hover:border-gold hover:text-gold'
                }
              >
                {choice * 20}
              </Link>
            ))}
          </nav>
        }
      />

      <Panel
        title="What the newest tokens can be priced by"
        source="market"
        sourceDetail="CoinGecko onchain API for pools and prices; Jupiter for the feed Fogless already reads"
        actions={<CoinGeckoAttribution />}
      >
        <p className="max-w-prose text-sm text-cream">
          Of the <span className="num">{stats.tokens}</span> newest Solana tokens CoinGecko lists, the market
          feed Fogless already reads can price <span className="num">{stats.feedPriced}</span>.{' '}
          {stats.coingeckoOnly > 0 ? (
            <>
              <span className="num text-gold">{stats.coingeckoOnly}</span> tokens carrying{' '}
              <span className="num">{formatUsd(stats.coingeckoOnlyVolumeUsd)}</span> of 24h volume are priced
              by CoinGecko only, {blindShare}% of this cohort. {freshCohortNote(stats.feedPriced)}
            </>
          ) : (
            <>Every token in this cohort could be priced by both sources.</>
          )}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Tokens" value={stats.tokens} sub={`${stats.pagesScanned * 20} pools read`} />
          <Stat label="Priced by both" value={stats.both} sub={`${stats.over100bps} above 1% gap`} />
          <Stat label="CoinGecko only" value={stats.coingeckoOnly} sub={`${blindShare}% of the cohort`} />
          <Stat label="Feed only" value={stats.marketOnly} sub="feed saw what CoinGecko missed" />
          <Stat
            label="Median divergence"
            value={
              stats.medianDivergenceBps === null ? '—' : `${(stats.medianDivergenceBps / 100).toFixed(2)}%`
            }
            sub={`p90 ${stats.p90DivergenceBps === null ? '—' : `${(stats.p90DivergenceBps / 100).toFixed(2)}%`}`}
          />
          <Stat label="Cohort 24h volume" value={formatUsd(stats.volume24hUsd)} sub="all pools read" />
        </div>
      </Panel>

      <Panel
        className="mt-6"
        title="The cohort"
        actions={
          <div className="flex items-center gap-2">
            <CopyButton value={markdown} label="Copy the study as Markdown" />
            <a
              href={`/api/long-tail?format=md&pages=${wanted}`}
              className="label text-[10px] text-ash transition-colors hover:text-gold"
            >
              Markdown
            </a>
            <a
              href={`/api/long-tail?pages=${wanted}`}
              className="label text-[10px] text-ash transition-colors hover:text-gold"
            >
              JSON
            </a>
          </div>
        }
      >
        <CoverageTable rows={report.rows} />
      </Panel>

      <Panel className="mt-6" title="How this is generated">
        <ul className="max-w-prose space-y-2 text-sm text-ash">
          <li>
            The cohort is the newest Solana pools CoinGecko lists, one row per base token, keeping the deepest
            pool. SOL, USDC and USDT are quote legs and are left out.
          </li>
          <li>
            CoinGecko&apos;s price comes from its onchain token read. The market feed is the Jupiter token
            API, the same feed the token dossier uses, so the two columns are independent sources rather than
            one number relabelled.
          </li>
          <li>
            Divergence is the gap between the two, as a share of the CoinGecko price, and only where both
            priced the token. A missing price means that source is blind to the token, not that the token is
            worthless.
          </li>
          <li>
            The cohort is CoinGecko&apos;s own index, so its coverage of it is true by construction. The
            number that carries information is what the second feed can price, and how far the two disagree
            where they overlap.
          </li>
          <li>
            A pool minutes old is not a market. Read the divergence column as disagreement between two
            sources, never as an opportunity.
          </li>
        </ul>
        <p className="mt-3 text-xs text-ash">
          Generated {report.at.replace('T', ' ').slice(0, 16)} UTC, spanning {spanText(stats.spanMinutes)} of
          pool creation. Prices are from <CoinGeckoAttribution compact /> and the Jupiter token API.
        </p>
      </Panel>
    </Shell>
  );
}
