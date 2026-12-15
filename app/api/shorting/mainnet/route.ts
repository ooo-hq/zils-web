import { ShortingServiceError, fetchMainnetMarket, fetchMainnetParams } from '../../../../lib/shorting-server';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 's-maxage=30, stale-while-revalidate=60' };
  const url = new URL(request.url);
  const netuidParam = url.searchParams.get('netuid');

  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]);
    if (netuidParam !== null) {
      const netuid = Number(netuidParam);
      if (!Number.isInteger(netuid) || netuid < 1 || netuid > 65535) {
        return Response.json(
          { error: 'Invalid netuid parameter.' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      const market = await fetchMainnetMarket(netuid, signal);
      return Response.json(market, { headers });
    }
    const params = await fetchMainnetParams(signal);
    return Response.json(params, { headers });
  } catch (error) {
    const known = error instanceof ShortingServiceError;
    return Response.json(
      { error: known ? error.message : 'Could not query Bittensor mainnet RPC.' },
      { status: known ? error.status : 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
