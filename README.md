# Fogless — Long Tail Solana Price Coverage & Two-Source Check

[![Solana](https://img.shields.io/badge/Solana-Mainnet-14F195?logo=solana&logoColor=black)](https://solana.com)
[![CoinGecko API](https://img.shields.io/badge/Data-CoinGecko_API-8DC63F?logo=coingecko&logoColor=white)](https://www.coingecko.com/en/api)
[![License: All Rights Reserved](https://img.shields.io/badge/License-All_Rights_Reserved-111111.svg)](./LICENSE)

[Live Study (`fogless.xyz/long-tail`)](https://fogless.xyz/long-tail) · [Price Check (`$BONK`)](https://fogless.xyz/price-check?mint=%24BONK&size=250000) · [Attributed Markdown](https://fogless.xyz/api/long-tail?format=md) · [Agent Guide (`/llms.txt`)](https://fogless.xyz/llms.txt) · [Keyless MCP (`/mcp`)](https://fogless.xyz/mcp)

This repository is the standalone source-available public release of **Fogless Long Tail**, built from 1 December 2026 for [Long Tail: Analytics, Data & Media with Coingecko Data](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/).

Most Solana tools price a token from a single market feed. That feed is blind to tokens whose pools opened minutes ago — exactly where new long-tail volume appears first. Fogless reads CoinGecko's newest Solana pools cohort, prices every token independently from CoinGecko's onchain API and Jupiter, and publishes both numbers, their disagreement, and which source could not price the token at all.

| Long tail cohort study (`/long-tail`) | Single-token price & depth check (`/price-check`) |
| --- | --- |
| ![The long tail coverage study](./docs/screenshots/long-tail-coverage.png) | ![The price check with an order size](./docs/screenshots/price-check.png) |

## Built from 1 December 2026

Fogless is an existing Solana intelligence product ([fogless.xyz](https://fogless.xyz)). Starting 1 December 2026, we built this independent second-source pricing layer:

- **CoinGecko Onchain Client ([`src/lib/market/coingecko.ts`](./src/lib/market/coingecko.ts)):** Server-side client with 60-second TTL caching, rate-limit handling, and both Demo and Pro API host support.
- **Long Tail Coverage Study (`/long-tail`, `/api/long-tail?format=md`):** Reads 1–5 pages of newest Solana pools from CoinGecko, joins against Jupiter's token feed, computes median & p90 divergence, and quantifies the blind spot (count and 24h volume priced by CoinGecko alone).
- **Single-Token Price & Pool Depth Check (`/price-check?mint=&size=`):** Resolves a Solana mint or `$SYMBOL`, compares both prices, and evaluates an order size as a percentage of pool reserve.
- **Keyless MCP Endpoint (`/mcp`, `/llms.txt`):** Exposes `price_check` over Streamable HTTP JSON-RPC so AI agents can verify token pricing grounded in two independent sources.

## Deep CoinGecko API integration across Fogless

CoinGecko API is deeply integrated across the entire [Fogless](https://fogless.xyz) intelligence stack — not as a single widget, but as an independent market-truth layer across live discovery, single/batch agent pricing, and historical wallet forensics. All CoinGecko calls run strictly server-side with `COINGECKO_API_KEY` (auto-selecting `x-cg-pro-api-key` on Pro or `x-cg-demo-api-key` on Demo, never exposed to the browser):

| Layer | CoinGecko Endpoint | Role in Fogless |
| --- | --- | --- |
| **Long Tail Cohort Study** (`/long-tail`, `/api/long-tail?format=md`) | `GET /onchain/networks/new_pools?networks=solana&page=1..5` | Discovers Solana's newest liquidity pools with reserve USD, 24h volume, and pool creation timestamps |
| **Two-Source & Depth Pricing** (`/price-check`, MCP `price_check`) | `GET /onchain/networks/solana/tokens/multi/{addresses}` | Batch-fetches live USD price, pool liquidity reserve, 24h volume, and market cap; joined against Jupiter to expose blind spots and order-size impact |
| **AI Agent & Ask Batch Pricing** (production `fogless.xyz/mcp` & `/ask`) | `GET /onchain/networks/solana/tokens/multi/{addresses}` | Powers `price_check_batch` (up to 30 Solana tokens in one CoinGecko + Jupiter batch, 0 Solana RPC calls) alongside keyless `price_check` |
| **Historical Wallet & Swap Forensics** (production `fogless.xyz/ask` & Engine) | `GET /coins/solana/market_chart/range` & `/coins/solana/contract/{mint}/market_chart/range` | Primary historical USD quote source (cached in SQLite for completed windows) for wallet peaks (*"When was this wallet worth the most?"*), dated wallet rankings, and historical swap valuation |

- **Caching & Integrity:** 60-second TTL caching + rate-limit handling on live on-chain endpoints, immutable caching on completed historical windows, honest `—` dashes whenever a token cannot be priced (never `$0`), and zero trade advice.
- **Attribution:** **Data by [CoinGecko API](https://www.coingecko.com/en/api)** appears on every web page, table column, Markdown report, `/ask` card, and MCP JSON-RPC response.

## How Solana is used

- Validates base58 SPL token mint addresses (`src/lib/solana/base58.ts`), excludes standard quote assets (`SOL`, `USDC`, `USDT`) from cohort distortion, and cross-references CoinGecko's Solana onchain pools against Jupiter's Solana token feed (`https://lite-api.jup.ag`).
- Evaluates order sizes directly against on-chain Solana DEX pool reserves to surface price-impact risk before anyone mistakes a pool discrepancy for an arbitrage opportunity.

## Honest limits

- Because the cohort originates from CoinGecko's new-pools list, CoinGecko's coverage of that cohort is 100% by construction; the study states this explicitly and leads with what the second feed cannot price.
- A pool minutes old is not a deep market. Divergence means disagreement between sources or thin pools, never trade advice.
- Missing prices are rendered as `—`, never `0`.

## Setup and local run

Requires Node.js `>=22`.

```bash
npm install
cp .env.example .env.local
# Add your CoinGecko API key in .env.local (Demo key works out of the box with the default COINGECKO_API_BASE)
npm test
npm run dev
```

Open [http://localhost:3100/long-tail](http://localhost:3100/long-tail) or [http://localhost:3100/price-check?mint=$BONK&size=250000](http://localhost:3100/price-check?mint=$BONK&size=250000).

### Verification scripts

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## License

All Rights Reserved (Source-Available) — see [LICENSE](./LICENSE).
