import type { NextRequest } from 'next/server';
import { formatUsd } from '@/lib/format/format';
import { COINGECKO_ATTRIBUTION_URL } from '@/lib/market/coingecko';
import { searchTokens } from '@/lib/market/jupiter';
import { priceText, readPriceCheck, sizeCheck } from '@/lib/market/price-check';
import { SITE_URL } from '@/lib/site';
import { isAddress } from '@/lib/solana/base58';

const TOOL = {
  name: 'price_check',
  description:
    'Price one Solana token from CoinGecko onchain API and Jupiter, reporting both prices, their gap, pool reserve, 24h volume, market cap, and optional order-size depth impact. Never trade advice.',
  inputSchema: {
    type: 'object',
    properties: {
      token: { type: 'string', description: 'Solana SPL mint address or symbol like $BONK.' },
      sizeUsd: { type: 'number', description: 'Optional order size in USD to compare against pool reserve.' },
    },
    required: ['token'],
  },
};

function jsonRpc(id: unknown, result: unknown) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: id ?? null, result }), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

async function resolveMint(query: string): Promise<string | null> {
  const clean = query.trim().replace(/^\$/, '');
  if (isAddress(clean)) return clean;
  if (!clean) return null;
  const found = await searchTokens(clean);
  return found[0]?.mint ?? null;
}

export async function POST(request: NextRequest) {
  let body: { id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }), {
      status: 400,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }

  if (body.method === 'initialize') {
    return jsonRpc(body.id, {
      protocolVersion: '2025-03-26',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'fogless-long-tail', version: '0.1.0', websiteUrl: SITE_URL },
    });
  }

  if (body.method === 'tools/list') {
    return jsonRpc(body.id, { tools: [TOOL] });
  }

  if (body.method === 'tools/call') {
    const name = body.params?.name;
    const args = (body.params?.arguments ?? {}) as { token?: unknown; sizeUsd?: unknown };
    if (name !== 'price_check') {
      return jsonRpc(body.id, { isError: true, content: [{ type: 'text', text: `Unknown tool: ${String(name)}` }] });
    }
    if (typeof args.token !== 'string' || !args.token.trim()) {
      return jsonRpc(body.id, {
        isError: true,
        content: [{ type: 'text', text: 'Invalid arguments: token must be a mint address or symbol like $BONK.' }],
      });
    }
    const mint = await resolveMint(args.token);
    if (!mint) {
      return jsonRpc(body.id, {
        isError: true,
        content: [{ type: 'text', text: `No token matches "${args.token}".` }],
      });
    }
    const check = await readPriceCheck(mint);
    const sized =
      typeof args.sizeUsd === 'number' && Number.isFinite(args.sizeUsd) && args.sizeUsd > 0
        ? sizeCheck(args.sizeUsd, check.liquidityUsd)
        : null;
    const lines = [
      check.sentence,
      ...(sized ? [sized.sentence] : []),
      `Read live: CoinGecko onchain API (${COINGECKO_ATTRIBUTION_URL}) and Jupiter token API, for ${check.mint}.`,
      `Pool reserve ${formatUsd(check.liquidityUsd)} · 24h volume ${formatUsd(check.volume24hUsd)} · market cap ${formatUsd(check.marketCapUsd)}.`,
      `CoinGecko ${priceText(check.coingeckoUsd)} · feed ${priceText(check.feedUsd)}.`,
      'No advice: Fogless reports two independent prices and their gap, never whether to trade.',
    ];
    return jsonRpc(body.id, { content: [{ type: 'text', text: lines.join('\n') }], structuredContent: check });
  }

  return jsonRpc(body.id, { isError: true, content: [{ type: 'text', text: `Unsupported method: ${String(body.method)}` }] });
}

export async function GET(request: NextRequest) {
  if (request.headers.get('accept')?.includes('text/html')) {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fogless MCP</title></head>
<body style="font-family:system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 1rem;background:#0d0d0d;color:#f5f0e6">
<h1>Fogless Long Tail MCP</h1>
<p>Streamable HTTP MCP endpoint exposing keyless <code>price_check(token, sizeUsd?)</code>. Data by <a style="color:#d4af37" href="${COINGECKO_ATTRIBUTION_URL}">CoinGecko API</a> and Jupiter.</p>
<p>Send <code>POST /mcp</code> with JSON-RPC 2.0 (<code>initialize</code>, <code>tools/list</code>, <code>tools/call</code>). See <a style="color:#d4af37" href="/llms.txt">/llms.txt</a>.</p>
</body></html>`;
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  return new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS' } });
}
