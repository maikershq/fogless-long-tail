/** Where a value came from. Every number the UI shows carries one of these. */
export type Source = 'live' | 'archive' | 'market' | 'derived' | 'ai';

export type SourceFailure =
  'timeout' | 'rate_limited' | 'unavailable' | 'not_found' | 'invalid' | 'not_cached';

export interface Sourced<T> {
  data: T;
  source: Source;
  at: string;
  latencyMs: number;
}

export class SourceError extends Error {
  readonly source: Source;
  readonly reason: SourceFailure;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(
    source: Source,
    reason: SourceFailure,
    message: string,
    status?: number,
    retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'SourceError';
    this.source = source;
    this.reason = reason;
    this.status = status;
    if (retryAfterMs !== undefined && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
      this.retryAfterMs = Math.ceil(retryAfterMs);
    }
  }
}

/** Suggested retry delay (ms) for a retryable SourceError, with a safe 5 s floor on rate limits. */
export function retryAfterOf(error: unknown): number | undefined {
  if (!(error instanceof SourceError)) return undefined;
  if (error.retryAfterMs && error.retryAfterMs > 0) return error.retryAfterMs;
  if (error.reason === 'rate_limited') return 5_000;
  if (error.reason === 'timeout') return 3_000;
  return undefined;
}

export function sourced<T>(data: T, source: Source, startedAt: number): Sourced<T> {
  return { data, source, at: new Date().toISOString(), latencyMs: Math.round(performance.now() - startedAt) };
}

/** Settle a promise into either its value or the error, so one failing source never breaks a page. */
export async function settle<T>(
  promise: Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: SourceError }> {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    if (error instanceof SourceError) return { ok: false, error };
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: new SourceError('derived', 'unavailable', message) };
  }
}

const SOURCE_NAME: Record<Source, string> = {
  live: 'The Solana RPC',
  archive: 'The Fogless archive',
  market: 'The market data feed',
  derived: 'Fogless',
  ai: 'The AI analyst',
};

const RETRY = 'Try again in a few seconds.';

/** The archive could not be reached at all: pages switch to live-only mode instead of a retry message. */
export function isArchiveDown(error: unknown): boolean {
  return error instanceof SourceError && error.source === 'archive' && error.reason === 'unavailable';
}

/** One plain sentence for the visitor: which source failed and how. Never leaks URLs or method names. */
export function explainFailure(error: unknown): string {
  if (!(error instanceof SourceError)) return `Something failed while reading the chain. ${RETRY}`;
  const who = SOURCE_NAME[error.source];
  switch (error.reason) {
    case 'rate_limited':
      return `${who} is rate limiting Fogless right now. ${RETRY}`;
    case 'timeout':
      return `${who} took too long to answer. ${RETRY}`;
    case 'not_cached':
      return `${who} has not computed this yet.`;
    case 'not_found':
      return `${who} has no record of this.`;
    case 'invalid':
      return `${who} rejected the request.`;
    default:
      return isArchiveDown(error)
        ? `${who} is offline. Live data still works.`
        : `${who} is unavailable. ${RETRY}`;
  }
}
