import type { CgToken } from './coingecko';
import type { TokenMeta } from './jupiter';

/** Builders for the two price shapes, so a test or a story states only the fields it cares about. */

export const cgToken = (over: Partial<CgToken> = {}): CgToken => ({
  mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  name: 'Bonk',
  symbol: 'BONK',
  priceUsd: 0.0000241,
  marketCapUsd: 1_820_000_000,
  reserveUsd: 41_300_000,
  volume24hUsd: 96_400_000,
  coinId: 'bonk',
  ...over,
});

export const tokenMeta = (over: Partial<TokenMeta> = {}): TokenMeta => ({
  mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  symbol: 'BONK',
  name: 'Bonk',
  icon: null,
  decimals: 5,
  usdPrice: 0.0000242,
  mcap: 1_810_000_000,
  fdv: null,
  liquidity: 41_000_000,
  holderCount: null,
  circSupply: null,
  totalSupply: null,
  organicScore: null,
  organicScoreLabel: null,
  isVerified: true,
  tags: [],
  priceChange24h: null,
  volume24h: 95_000_000,
  audit: {
    mintAuthorityDisabled: true,
    freezeAuthorityDisabled: true,
    topHoldersPercentage: null,
    devBalancePercentage: null,
  },
  website: null,
  twitter: null,
  createdAt: null,
  ...over,
});
