import { streamSchema } from '@/lib/shorting-streaming';

export async function GET() {
  try {
    const response = await fetch('https://raw.githubusercontent.com/ooo-hq/zils-web/shorting-v4-data/latest.json', {
      cache: 'force-cache', next: { revalidate: 180 }, signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const data = streamSchema.parse(await response.json());
      return Response.json(data, { headers: { 'Cache-Control': 'public, s-maxage=120' } });
    }
  } catch {
    // V4 has an independent archive. Keep daily forecasts available on a V4 outage.
  }
  return Response.json({ error: 'Streaming forecasts unavailable.' }, { status: 503 });
}
