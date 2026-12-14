import Link from 'next/link';
import { CoinGeckoAttribution } from '@/components/brand/CoinGeckoAttribution';
import { Chip, EmptyState, Panel, Stat } from '@/components/ui/Panel';
import { CopyButton } from '@/components/ui/Copy';
import { formatUsd } from '@/lib/format/format';
import type { PriceCheck, PriceVerdict, SizeCheck } from '@/lib/market/price-check';
import { priceText } from '@/lib/market/price-check';

const TONE: Record<PriceVerdict, 'ok' | 'warn' | 'stop' | 'gold' | 'neutral'> = {
  agree: 'ok',
  disagree: 'warn',
  wide: 'stop',
  'one-source': 'gold',
  unpriced: 'neutral',
};

const LABEL: Record<PriceVerdict, string> = {
  agree: 'Both sources agree',
  disagree: 'Sources disagree',
  wide: 'Sources far apart',
  'one-source': 'One source only',
  unpriced: 'No price',
};

/** The verdict on one token, in plain words, with both prices, the pool behind them and, on request, what an order of a given size does to that pool. */
export function PriceCheckView({ check, size }: { check: PriceCheck; size?: SizeCheck | null }) {
  const gap = check.divergenceBps === null ? '—' : `${(check.divergenceBps / 100).toFixed(2)}%`;
  return (
    <Panel
      title="The two prices"
      source="market"
      sourceDetail="CoinGecko onchain API and the Jupiter token API, read just now"
      actions={<CoinGeckoAttribution />}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Chip tone={TONE[check.verdict]}>{LABEL[check.verdict]}</Chip>
        <Link
          href={`/a/${check.mint}`}
          className="max-w-full truncate font-medium text-cream transition-colors hover:text-gold"
        >
          {check.symbol || 'Token'}
        </Link>
        <span className="hidden truncate font-mono text-[10px] text-ash sm:inline">{check.mint}</span>
        <CopyButton value={check.mint} label="Copy mint" />
      </div>
      <p className="mt-3 max-w-prose text-sm text-cream">{check.sentence}</p>
      {size && (
        <p className="mt-2 max-w-prose text-sm text-ash">
          {size.sentence}
          {size.band !== 'deep' && size.band !== 'unknown' && (
            <span className="text-warn"> Size is the risk, not the price.</span>
          )}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="CoinGecko" value={priceText(check.coingeckoUsd)} sub="second source" />
        <Stat label="Market feed" value={priceText(check.feedUsd)} sub="Jupiter, the feed Fogless reads" />
        <Stat label="Gap" value={gap} sub="share of the CoinGecko price" />
        <Stat label="Pool reserve" value={formatUsd(check.liquidityUsd)} sub="liquidity behind it" />
        <Stat label="24h volume" value={formatUsd(check.volume24hUsd)} />
        <Stat label="Market cap" value={formatUsd(check.marketCapUsd)} />
        {size && (
          <Stat
            label="Your order"
            value={formatUsd(size.sizeUsd)}
            sub={size.sharePct === null ? 'depth unknown' : `${size.sharePct.toFixed(2)}% of the reserve`}
          />
        )}
      </div>
      <p className="mt-4 max-w-prose text-xs text-ash">
        A gap means the two sources are reading different pools, or one is behind. It is not a signal to
        trade, and Fogless never says whether to. Compare the whole market on{' '}
        <Link href="/long-tail" className="text-gold">
          long tail coverage
        </Link>
        .
      </p>
    </Panel>
  );
}

/** The page body before a token is given, or when the one given could not be read. */
export function PriceCheckPrompt({ query, error }: { query?: string; error?: string }) {
  return (
    <Panel title="One token, two prices">
      {error ? (
        <EmptyState title="That token could not be read">{error}</EmptyState>
      ) : (
        <EmptyState title="Give a token to check">
          Paste a mint address or type a symbol like <span className="text-cream">$BONK</span>
          {query ? ` — nothing matched “${query}”.` : '.'} Fogless prices it from CoinGecko and from the
          market feed it already reads, then says whether the two agree.
        </EmptyState>
      )}
    </Panel>
  );
}
