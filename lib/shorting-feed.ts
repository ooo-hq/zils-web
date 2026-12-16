import { feedSchema } from './shorting-ledger';

export async function loadShortingFeed() {
  try {
    const response = await fetch('https://raw.githubusercontent.com/ooo-hq/zils-web/shorting-data/latest.json', {
      cache: 'force-cache', next: { revalidate: 300 }, signal: AbortSignal.timeout(5000),
    });
    if (response.ok) return feedSchema.parse(await response.json());
  } catch {
    // Retain the explicitly dated launch snapshot if the public archive is unavailable.
  }
  return null;
}
