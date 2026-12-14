# Fogless Long Tail Public Repository Rules

This repository (`maikershq/fogless-long-tail`) is the **PUBLIC** standalone open-source release of Fogless's Long Tail CoinGecko integration. Full Fogless SaaS code, private engine/archive infrastructure, billing, and deployment scripts remain private in `maikershq/fogless-webapp` and `maikershq/fogless-engine`.

## Never commit here

- Server IPs, SSH aliases (`mkr`), Coolify service IDs, Cloudflare ruleset IDs, TLS/proxy configs, or deployment scripts.
- Proprietary Fogless SaaS billing, auth/VIP gate, forensic archive engine, internal postmortems, or outreach/launch kits.
- Real API keys, `.env` / `.env.local` files, local developer paths (`/Users/<name>/...`), or large video binaries.

## Before pushing

1. Run `npm run typecheck && npm run lint && npm test && npm run build`.
2. Verify zero secrets, IPs, or internal infrastructure strings in `git diff --cached`.
