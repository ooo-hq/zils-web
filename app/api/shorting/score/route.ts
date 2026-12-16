import { loadShortingFeed } from '../../../../lib/shorting-feed';
import showcase from '../../../../data/shorting-showcase.json';
import {
  ShortingServiceError,
  checkRateLimit,
  clientIpFromRequest,
  scoreLiveSubnet,
  shortingLiveConfig,
} from '../../../../lib/shorting-server';

const ALLOWED = new Set(showcase.live_subnets.map(row => row.netuid));

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET() {
  const cfg = shortingLiveConfig();
  return Response.json(
    {
      configured: cfg.configured,
      customModel: cfg.customModel,
      stockModel: cfg.stockModel,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  const ip = clientIpFromRequest(request);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    return Response.json(
      { error: `Rate limit reached. Try again in ${limit.retryAfterSec}s.` },
      { status: 429, headers: { ...headers, 'Retry-After': String(limit.retryAfterSec) } },
    );
  }

  let body: { netuid?: unknown; force?: unknown };
  try {
    body = (await request.json()) as { netuid?: unknown; force?: unknown };
  } catch {
    return Response.json({ error: 'Request body must be valid JSON.' }, { status: 400, headers });
  }

  const netuid = Number(body.netuid);
  if (!Number.isInteger(netuid) || netuid < 1 || netuid > 65535) {
    return Response.json({ error: 'Provide a valid integer netuid.' }, { status: 400, headers });
  }

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]);
    const allowed = ALLOWED.has(netuid) ? ALLOWED : new Set((await loadShortingFeed())?.latest.rows.map(r => r.netuid));
    const result = await scoreLiveSubnet(netuid, allowed, signal, fetch, Boolean(body.force));
    return Response.json(result, { headers });
  } catch (error) {
    const known = error instanceof ShortingServiceError;
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return Response.json(
      {
        error: known
          ? error.message
          : timedOut
            ? 'The Zils API timed out. Try again shortly.'
            : 'Could not reach the Zils API.',
      },
      { status: known ? error.status : timedOut ? 504 : 502, headers },
    );
  }
}
