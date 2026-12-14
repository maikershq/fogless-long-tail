import type { Source } from '@/lib/source';
import { cn } from '@/lib/cn';

const LABEL: Record<Source, string> = {
  live: 'Live',
  archive: 'Archive',
  market: 'Market',
  derived: 'Derived',
  ai: 'AI',
};

const HINT: Record<Source, string> = {
  live: 'Read from Solana RPC just now',
  archive: 'Computed from the Fogless history archive',
  market: 'Market data from Jupiter and CoinGecko',
  derived: 'Computed by Fogless from the data shown',
  ai: 'Written by the AI analyst from tool results',
};

/** Small provenance chip. Every number on screen sits next to one. */
export function SourceTag({
  source,
  className,
  detail,
}: {
  source: Source;
  className?: string;
  detail?: string;
}) {
  return (
    <span
      title={detail ? `${HINT[source]}. ${detail}` : HINT[source]}
      className={cn(
        'label inline-flex items-center gap-1.5 rounded-full border border-hairline px-2 py-0.5 text-[9px] text-ash',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 rounded-full',
          source === 'live' && 'animate-pulse-dot bg-divergence',
          source === 'archive' && 'bg-gold',
          source === 'market' && 'bg-cream',
          source === 'derived' && 'bg-ash',
          source === 'ai' && 'border border-gold bg-transparent',
        )}
      />
      {LABEL[source]}
    </span>
  );
}
