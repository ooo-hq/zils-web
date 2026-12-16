import { loadShortingFeed } from '@/lib/shorting-feed';

export async function GET() {
  const feed = await loadShortingFeed();
  return feed
    ? Response.json(feed, { headers: { 'Cache-Control': 'public, s-maxage=300' } })
    : Response.json({ error: 'Forecast archive unavailable.' }, { status: 503 });
}
