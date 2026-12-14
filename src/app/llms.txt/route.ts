import { SITE_URL } from '@/lib/site';

export function GET() {
  const body = [
    '# Fogless Long Tail',
    '',
    '> Solana newest-token price study and two-source price check powered by CoinGecko onchain API and Jupiter. Unknown values are "—", never guessed.',
    '',
    '## MCP',
    '',
    `- Endpoint: ${SITE_URL}/mcp (POST JSON-RPC 2.0; open in browser for guide)`,
    '- Open tool: price_check(token, sizeUsd?) — two prices (CoinGecko + Jupiter), gap, pool reserve, 24h volume, market cap, and optional order-size pool share.',
    '',
    '## Pages & Endpoints',
    '',
    `- Long tail coverage study: ${SITE_URL}/long-tail`,
    `- Attributed Markdown report: ${SITE_URL}/api/long-tail?format=md`,
    `- Single-token price check: ${SITE_URL}/price-check?mint={mint|$SYMBOL}&size={usd}`,
    '',
  ].join('\n');
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
