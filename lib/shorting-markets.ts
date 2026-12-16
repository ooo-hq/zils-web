import { z } from 'zod';
import type { Feed } from './shorting-ledger';

const market = z.object({
  id: z.number().int().min(1).max(65535), name: z.string().max(512), registered: z.number().int().nonnegative(),
  price: z.number().positive(), pool: z.number().positive(), proceeds: z.number().nonnegative(), room: z.number().nonnegative(),
}).strict();

export const frameSchema = z.object({
  block: z.number().int().positive(), hash: z.string().regex(/^0x[0-9a-f]{64}$/i), time: z.number().int().positive(),
  cap: z.number().nonnegative(), enabled: z.boolean(), rows: z.array(market).min(1).max(2048),
}).strict().refine(f => new Set(f.rows.map(r => r.id)).size === f.rows.length && f.rows.every(r => r.registered <= f.block));

export const marketHistory = z.array(frameSchema).min(1).max(48).refine(list =>
  list.every((f, i) => !i || (f.block > list[i-1].block && f.time > list[i-1].time)));

export type MarketFrame = z.infer<typeof frameSchema>;
export type Pool = MarketFrame['rows'][number];
export const samePool = (a: Pool, b: Pick<Pool, 'id' | 'registered'>) => a.id === b.id && a.registered === b.registered;

// Compare equal-sized top groups on the shared universe. Zero balances are never counted as crowded.
export function compareMarkets(frames: MarketFrame[], index: number, forecast?: Feed['latest']) {
  const frame = frames[index];
  const prior = frames[index - 1]?.rows;
  const next = frames[index + 1]?.rows;
  const scores = forecast && forecast.block <= frame.block ? forecast.rows : [];
  const rows = frame.rows.map(r => {
    const prev = prior?.find(p => samePool(p, r));
    const later = next?.find(p => samePool(p, r));
    const signal = scores.find(s => s.netuid === r.id && s.registered === r.registered);
    return {
      ...r, share: r.proceeds * 100 / r.pool, drop: signal?.custom.p_drop10 ?? null,
      change: prev ? r.proceeds - prev.proceeds : null,
      move: prev ? (r.price / prev.price - 1) * 100 : null,
      next: later ? (later.price / r.price - 1) * 100 : null,
      first: !!prev && !prev.proceeds && r.proceeds > 0,
    };
  });
  const matched = rows.filter(r => r.drop !== null);
  function leaders(key: 'share' | 'drop') {
    return new Set([...matched].sort((a,b) => b[key]! - a[key]! || a.id - b.id)
      .slice(0, 20).filter(r => r[key]! > 0).map(r => r.id));
  }
  const crowd = leaders('share'), radar = leaders('drop');
  return rows.map(r => ({
    ...r,
    group: r.drop === null ? 'unscored' : crowd.has(r.id) ? radar.has(r.id) ? 'both' : 'market'
      : radar.has(r.id) ? 'model' : 'neither',
  }));
}
