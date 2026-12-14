import { NextResponse, type NextRequest } from 'next/server';
import { renderCoverageMarkdown, type CoverageReport } from '@/lib/market/coverage';
import { readCoverage } from '@/lib/market/coverage-read';
import { coingeckoConfigured } from '@/lib/market/coingecko';
import { SourceError, explainFailure } from '@/lib/source';
import { TtlCache } from '@/lib/ttl-cache';

const DEFAULT_PAGES = 3;
const MAX_PAGES = 5;
const reportCache = new TtlCache<CoverageReport>(16);

export async function GET(request: NextRequest) {
  if (!coingeckoConfigured()) {
    return NextResponse.json(
      { error: 'COINGECKO_API_KEY is not configured; second price source is off.' },
      { status: 503 },
    );
  }
  const rawPages = Number(request.nextUrl.searchParams.get('pages') ?? DEFAULT_PAGES);
  const pages = Number.isInteger(rawPages) && rawPages >= 1 && rawPages <= MAX_PAGES ? rawPages : DEFAULT_PAGES;
  const format = request.nextUrl.searchParams.get('format') ?? 'json';

  try {
    const report = await reportCache.getOrLoad(`p:${pages}`, 60_000, () => readCoverage({ pages }));
    if (format === 'md' || format === 'markdown') {
      return new Response(renderCoverageMarkdown(report), {
        headers: {
          'content-type': 'text/markdown; charset=utf-8',
          'cache-control': 'public, max-age=60',
        },
      });
    }
    return NextResponse.json(report, { headers: { 'cache-control': 'public, max-age=60' } });
  } catch (error) {
    const status = error instanceof SourceError && error.reason === 'rate_limited' ? 429 : 502;
    return NextResponse.json({ error: explainFailure(error) }, { status });
  }
}
