import { z } from 'zod';
import { RETURN_BINS } from './shorting';
import type { Forecast } from './shorting-ledger';

const positive = z.number().int().positive();
const probability = z.number().min(0).max(1);
const row = z.object({
  id: positive, eligible: z.boolean(), drop: probability, squeeze: probability, carry: probability,
  bands: z.array(probability).length(RETURN_BINS.length)
    .refine(values => Math.abs(values.reduce((a,b) => a+b, 0) - 1) < 1e-5),
});
const score = z.object({
  hits: z.number().int().min(0), evaluated: z.number().int().min(0).max(20),
  n: z.number().int().min(0), brier: z.number().min(0).max(2).nullable(),
}).refine(s => s.hits <= s.evaluated && s.evaluated <= s.n && (s.n === 0) === (s.brier === null));
const round = z.object({
  block: positive, date: z.string().date(), version: positive, backfill: z.boolean(),
});

export function move(p: {drop: number; squeeze: number}) {
  return Math.min(1, p.drop + p.squeeze);
}

export const streamSchema = z.object({
  history: z.array(z.object({
    date: z.string().date().nullable(), at: z.string().datetime({ offset: true }),
    block: positive, steps: positive, version: positive,
  })).min(1),
  rounds: z.array(round.extend({ score: score.nullable() })).min(1),
  latest: round.extend({
    origin: z.string().regex(/^0x[a-f0-9]{64}$/), created: z.string().datetime({ offset: true }).nullable(),
    picks: z.array(positive).max(20), rows: z.array(row).min(1),
  }),
}).refine(({ latest, rounds, history }) => {
  const picks = latest.rows.filter(r => r.eligible).sort((a,b) => move(b)-move(a) || a.id-b.id).slice(0,20);
  const first = rounds[0];
  const versions = new Map(history.map(h => [h.version, h.block]));
  return latest.block === first.block && latest.date === first.date && latest.version === first.version
    && first.backfill === latest.backfill && latest.backfill === (latest.created === null)
    && new Set(latest.rows.map(r => r.id)).size === latest.rows.length
    && picks.length === latest.picks.length && picks.every((r,i) => r.id === latest.picks[i])
    && history.every((h,i) => h.version === (history[i-1]?.version ?? 0) + h.steps && (!i || h.block > history[i-1].block))
    && rounds.every((r,i) => (versions.get(r.version) ?? Infinity) <= r.block && (!i || r.block < rounds[i-1].block));
});
export type Stream = z.infer<typeof streamSchema>;

export function matchedRows(stream: Stream, forecast: Forecast) {
  const f = stream.latest;
  if (f.block !== forecast.block || f.date !== forecast.date || f.origin !== forecast.hash || f.rows.length !== forecast.rows.length) return null;
  const byId = new Map(forecast.rows.map(r => [r.netuid,r]));
  if (f.rows.some(r => !byId.has(r.id) || r.eligible !== (byId.get(r.id)!.features.tao_in >= 1000))) return null;
  return f.rows.map(r => ({ ...r, subnet: byId.get(r.id)!, move: move(r) }));
}

export function liveRecord(rounds: Stream['rounds']) {
  return rounds.reduce((total, r) => {
    if (!r.backfill && r.score && r.score.n) {
      total.hits += r.score.hits;
      total.evaluated += r.score.evaluated;
      total.loss += (r.score.brier ?? 0) * r.score.n;
      total.n += r.score.n;
    }
    return total;
  }, { hits: 0, evaluated: 0, loss: 0, n: 0 });
}
