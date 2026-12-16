import { marketHistory } from '@/lib/shorting-markets';

export async function GET() {
  try {
    const res = await fetch('https://raw.githubusercontent.com/ooo-hq/zils-web/shorting-data/markets.json', {
      cache: 'force-cache', next: { revalidate: 180 }, signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const frames = marketHistory.parse(await res.json());
      return Response.json(frames, { headers: { 'Cache-Control': 'public, s-maxage=120' } });
    }
  } catch {
    // Leave the forecast and single-market APIs usable during an archive outage.
  }
  return Response.json({ error: 'Market snapshots unavailable.' }, { status: 503 });
}
