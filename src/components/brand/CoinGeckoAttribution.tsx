import { cn } from '@/lib/cn';
import { COINGECKO_ATTRIBUTION_URL } from '@/lib/market/coingecko';

/**
 * The credit CoinGecko asks for, next to every price that came from it. Required, not decorative:
 * the attribution guide is part of the API terms.
 */
export function CoinGeckoAttribution({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <a
      href={COINGECKO_ATTRIBUTION_URL}
      target="_blank"
      rel="noreferrer noopener"
      title="Prices from the CoinGecko API"
      className={cn(
        'label inline-flex items-center gap-1 rounded-full border border-hairline px-2 py-0.5 text-[9px] text-ash transition-colors hover:border-gold hover:text-gold',
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-gold" />
      {compact ? 'CoinGecko' : 'Data by CoinGecko'}
    </a>
  );
}
