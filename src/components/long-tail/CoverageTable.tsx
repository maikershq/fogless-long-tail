import Link from 'next/link';
import { CoinGeckoAttribution } from '@/components/brand/CoinGeckoAttribution';
import { Chip } from '@/components/ui/Panel';
import { CopyButton } from '@/components/ui/Copy';
import { cn } from '@/lib/cn';
import type { CoverageClass, CoverageRow } from '@/lib/market/coverage';
import { formatUsd } from '@/lib/format/format';

const CLASS_TONE: Record<CoverageClass, 'ok' | 'gold' | 'neutral' | 'warn'> = {
  both: 'ok',
  'coingecko-only': 'gold',
  'market-only': 'neutral',
  unpriced: 'warn',
};

const CLASS_TEXT: Record<CoverageClass, string> = {
  both: 'both sources',
  'coingecko-only': 'CoinGecko only',
  'market-only': 'feed only',
  unpriced: 'no price',
};

/** A price can be a fraction of a cent: two decimals would print $0.00 for almost every new token. */
export function formatPrice(value: number | null): string {
  if (value === null) return '—';
  if (value >= 1) return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (value >= 0.0001) return `$${value.toFixed(6).replace(/0+$/, '')}`;
  return `$${value.toExponential(2)}`;
}

function age(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function divergence(bps: number | null): string {
  if (bps === null) return '—';
  if (bps === 0) return '0';
  return bps >= 100 ? `${(bps / 100).toFixed(2)}%` : `${bps} bps`;
}

/** The cohort table: one row per token, two price columns, and which sources could price it. */
export function CoverageTable({ rows, className }: { rows: CoverageRow[]; className?: string }) {
  if (rows.length === 0) {
    return (
      <p className="py-6 text-sm text-ash">
        No pool came back for this read. The newest Solana pools change every second; try again.
      </p>
    );
  }
  return (
    <div className={cn('-mx-4 overflow-x-auto px-4', className)}>
      <table className="w-full min-w-[62rem] border-collapse text-sm">
        <thead>
          <tr className="hairline-b text-left">
            <th className="label py-2 pr-3 text-[10px] font-normal text-ash">Token</th>
            <th className="label py-2 pr-3 text-[10px] font-normal text-ash">Pool age</th>
            <th className="label py-2 pr-3 text-right text-[10px] font-normal text-ash">Liquidity</th>
            <th className="label py-2 pr-3 text-right text-[10px] font-normal text-ash">24h volume</th>
            <th className="label py-2 pr-3 text-right text-[10px] font-normal text-ash">
              <CoinGeckoAttribution compact />
            </th>
            <th className="label py-2 pr-3 text-right text-[10px] font-normal text-ash">Market feed</th>
            <th className="label py-2 pr-3 text-right text-[10px] font-normal text-ash">Divergence</th>
            <th className="label py-2 text-[10px] font-normal text-ash">Priced by</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.mint} className="hairline-b last:border-0">
              <td className="py-2 pr-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Link
                    href={`/a/${row.mint}`}
                    className="max-w-32 truncate font-medium text-cream transition-colors hover:text-gold"
                  >
                    {row.symbol}
                  </Link>
                  <span className="hidden truncate font-mono text-[10px] text-ash sm:inline">{row.mint}</span>
                  <CopyButton value={row.mint} label="Copy mint" />
                </div>
                {row.dex && <div className="text-[10px] text-ash">{row.dex}</div>}
              </td>
              <td className="num py-2 pr-3 text-xs text-ash">{age(row.ageMinutes)}</td>
              <td className="num py-2 pr-3 text-right text-cream">{formatUsd(row.liquidityUsd)}</td>
              <td className="num py-2 pr-3 text-right text-cream">{formatUsd(row.volume24hUsd)}</td>
              <td className="num py-2 pr-3 text-right text-cream">{formatPrice(row.coingeckoUsd)}</td>
              <td className="num py-2 pr-3 text-right text-cream">{formatPrice(row.feedUsd)}</td>
              <td
                className={cn(
                  'num py-2 pr-3 text-right',
                  row.divergenceBps !== null && row.divergenceBps > 100 ? 'text-warn' : 'text-ash',
                )}
              >
                {divergence(row.divergenceBps)}
              </td>
              <td className="py-2">
                <Chip tone={CLASS_TONE[row.pricedBy]}>{CLASS_TEXT[row.pricedBy]}</Chip>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
