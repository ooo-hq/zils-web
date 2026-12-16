import { z } from 'zod';
import { liveSubnetSchema, moveProbability, swingBlends, type ShortingFeatures } from './shorting';
import { WEEK } from './shorting-state';

export const swingQuestion = {
  type: 'noul',
  instructions: "Will this subnet's alpha price in TAO finish at least 10% higher or lower after 50,400 blocks (7 days)?",
} as const;

export function swingInputs(f: ShortingFeatures) {
  const keys = [
    'tao_in', 'vol_to_pool_ratio', 'trailing_7d_return_pct', 'trailing_7d_tao_flow_pct',
    'spot_vs_moving_pct', 'age_days', 'pool_tao_rank', 'owner_share_of_alpha_out_pct',
    'owner_stake_7d_change_pct', 'basket_alpha_7d_change_pct', 'top5_ck_alpha_share', 'new_reg_7d_ratio',
  ] as const;
  return Object.fromEntries(keys.map(key => [key, f[key]]));
}

const rowSchema = liveSubnetSchema.extend({
  registered: z.number().int(),
  entry: z.number().positive(),
  challenger: z.object({ model: z.string(), probability: z.number().min(0).max(1) }).optional(),
});

export const forecastSchema = z.object({
  date: z.string().date(),
  block: z.number().int().positive(),
  hash: z.string().regex(/^0x[0-9a-f]{64}$/i),
  rows: z.array(rowSchema).min(1),
  skipped: z.array(z.object({ netuid: z.number().int(), reason: z.string() })),
}).refine(f => f.rows.every(row => row.block_now === f.block)
  && new Set(f.rows.map(row => row.netuid)).size === f.rows.length);

export type Forecast = z.infer<typeof forecastSchema>;
const method = z.enum(['custom', 'stock', 'turnover', 'challenger', 'box', 'v3', 'v3Box']);
type Method = z.infer<typeof method>;

export function forecastPicks(f: Forecast) {
  const paired = f.rows.every(r => r.challenger);
  const predictions = f.rows.filter(r => r.features.tao_in >= 1000).map(r => ({
    netuid: r.netuid,
    custom: moveProbability(r.custom),
    stock: moveProbability(r.stock),
    turnover: r.features.vol_to_pool_ratio,
    ...(paired ? swingBlends(r.custom, r.challenger!.probability) : {}),
  }));
  const names: Method[] = ['custom', 'stock', 'turnover'];
  if (paired) names.push('challenger', 'box', 'v3', 'v3Box');
  const selections = names.map(name => ({
    name,
    picks: [...predictions].sort((a, b) => b[name]! - a[name]! || a.netuid - b.netuid)
      .slice(0, 20).map(r => r.netuid),
  }));
  return { date: f.date, block: f.block, hash: f.hash, predictions, selections };
}

export function settle(f: Forecast, block: number, closing: { id: number; registered: number; spot: number }[]) {
  if (block !== f.block + WEEK || !closing.length) throw new Error('Missing exact settlement block');
  const byId = new Map(closing.map(pool => [pool.id, pool]));
  const results = f.rows.map(r => {
    const pool = byId.get(r.netuid);
    if (!pool || pool.registered !== r.registered) {
      return { netuid: r.netuid, outcome: null, reason: pool ? 'replaced' : 'missing' };
    }
    if (!(pool.spot > 0 && Number.isFinite(pool.spot))) throw new Error('Invalid closing price');
    const change = (pool.spot - r.entry) / r.entry;
    // Preserve inclusive boundaries when decimal prices round a fraction below 10%.
    const outcome = Math.abs(change) + Number.EPSILON >= 0.1;
    return { netuid: r.netuid, exit: pool.spot, return_pct: change * 100, outcome };
  });
  const outcomes = new Map(results.map(r => [r.netuid, r.outcome]));
  const { predictions, selections } = forecastPicks(f);
  const valid = predictions.filter(r => outcomes.get(r.netuid) != null);
  const scores = selections.map(({ name, picks }) => {
    // Never replace a missing pick with a survivor. Brier uses the full eligible pool.
    const known = picks.filter(id => outcomes.get(id) != null);
    const brier = name === 'turnover' || !valid.length ? null : valid.reduce((sum, row) =>
      sum + 2 * (row[name]! - Number(outcomes.get(row.netuid))) ** 2, 0) / valid.length;
    return { name, picks, evaluated: known.length, hits: known.filter(id => outcomes.get(id)).length, brier };
  });
  return { date: f.date, block, results, scores, brierCount: valid.length };
}

export const feedSchema = z.object({
  latest: forecastSchema,
  rounds: z.array(z.object({
    date: z.string().date(),
    block: z.number().int().positive(),
    target: z.number().int().positive(),
    count: z.number().int().positive(),
    skipped: z.number().int().nonnegative(),
    voids: z.number().int().nonnegative(),
    hasPicks: z.boolean().optional(),
    brierCount: z.number().int().nonnegative().optional(),
    scores: z.array(z.object({
      name: method,
      brier: z.number().min(0).max(2).nullish(),
      evaluated: z.number().int().min(0).max(20),
      hits: z.number().int().min(0).max(20),
    }).refine(s => s.hits <= s.evaluated)).nullable(),
  }).refine(r => r.target === r.block + WEEK)).min(1),
}).refine(f => f.latest.date === f.rounds[0].date && f.latest.block === f.rounds[0].block
  && f.latest.rows.length === f.rounds[0].count);

export type Feed = z.infer<typeof feedSchema>;
