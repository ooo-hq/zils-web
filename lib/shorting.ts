import { z } from 'zod';

export const RETURN_BINS = [
  { key: 'lt_m20', label: '< -20%', short: '<-20', mid: -26.0, zone: 'profit' as const, desc: 'Alpha drops more than 20% over 7 days' },
  { key: 'm20_m14', label: '-20 to -14%', short: '-17', mid: -17.0, zone: 'profit' as const, desc: 'Alpha drops between 14% and 20% over 7 days' },
  { key: 'm14_m10', label: '-14 to -10%', short: '-12', mid: -12.0, zone: 'profit' as const, desc: 'Alpha drops between 10% and 14% over 7 days' },
  { key: 'm10_m6', label: '-10 to -6%', short: '-8', mid: -8.0, zone: 'profit' as const, desc: 'Alpha drops between 6% and 10% over 7 days' },
  { key: 'm6_m3', label: '-6 to -3%', short: '-4.5', mid: -4.5, zone: 'profit' as const, desc: 'Alpha drops between 3% and 6% over 7 days' },
  { key: 'm3_m1', label: '-3 to -1%', short: '-2', mid: -2.0, zone: 'mid' as const, desc: 'Alpha drops between 1% and 3% over 7 days' },
  { key: 'm1_p1', label: '-1 to +1%', short: '0', mid: 0.0, zone: 'mid' as const, desc: 'Alpha stays roughly flat between -1% and +1% over 7 days' },
  { key: 'p1_p3', label: '+1 to +3%', short: '+2', mid: 2.0, zone: 'loss' as const, desc: 'Alpha rises between 1% and 3% over 7 days' },
  { key: 'p3_p6', label: '+3 to +6%', short: '+4.5', mid: 4.5, zone: 'loss' as const, desc: 'Alpha rises between 3% and 6% over 7 days' },
  { key: 'p6_p10', label: '+6 to +10%', short: '+8', mid: 8.0, zone: 'loss' as const, desc: 'Alpha rises between 6% and 10% over 7 days' },
  { key: 'gt_p10', label: '> +10%', short: '>+10', mid: 18.0, zone: 'squeeze' as const, desc: 'Alpha squeezes higher by more than 10% over 7 days' },
] as const;

export type ReturnBinKey = (typeof RETURN_BINS)[number]['key'];

export const BIN_MIDPOINTS: Record<ReturnBinKey, number> = {
  lt_m20: -26.0,
  m20_m14: -17.0,
  m14_m10: -12.0,
  m10_m6: -8.0,
  m6_m3: -4.5,
  m3_m1: -2.0,
  m1_p1: 0.0,
  p1_p3: 2.0,
  p3_p6: 4.5,
  p6_p10: 8.0,
  gt_p10: 18.0,
};

export const SHORTING_QUESTIONS = {
  'subnet-short-return-band': {
    type: 'choice' as const,
    instructions:
      "Predict the 7-day forward price return band for this Bittensor subnet's alpha token using its deep on-chain pool, owner stake flow, validator basket, metagraph, whale concentration, and emission-burn state.",
    criteria: Object.fromEntries(RETURN_BINS.map((b) => [b.key, b.desc])),
  },
  'subnet-short-beats-carry': {
    type: 'noul' as const,
    instructions:
      'Under Bittensor SPEC-v2.3 subnet shorting (7-day max duration, dynamic burn APR shown in est_7d_carry_pct), will a short opened now finish net profitable after carry and fees?',
  },
  'subnet-short-drop10': {
    type: 'noul' as const,
    instructions: "Will this Bittensor subnet's alpha token drop by 10% or more over the next 7 days?",
  },
  'subnet-short-squeeze10': {
    type: 'noul' as const,
    instructions: "Will this Bittensor subnet's alpha token squeeze upward by 10% or more over the next 7 days?",
  },
};

export const scoreSchema = z.object({
  model: z.string().nullable().optional(),
  latency_ms: z.number().nullable().optional(),
  input_tokens: z.number().nullable().optional(),
  return_band_choice: z.string(),
  return_band_probs: z.record(z.string(), z.number()),
  exp_ret_7d_pct: z.number(),
  exp_short_pnl_pct: z.number(),
  p_box_drop10: z.number(),
  p_box_squeeze10: z.number(),
  p_beats_carry: z.number(),
  p_drop10: z.number(),
  p_squeeze10: z.number(),
});

export type ShortingScore = z.infer<typeof scoreSchema>;

// Drop and squeeze are disjoint events, but independently estimated tails can sum above one.
export function moveProbability(score: ShortingScore) {
  return Math.min(1, Math.max(0, score.p_drop10 + score.p_squeeze10));
}

export function swingBlends(score: ShortingScore, challenger: number) {
  const box = Math.min(1, Math.max(0, score.p_box_drop10 + score.p_box_squeeze10));
  return { box, challenger, v3: (moveProbability(score) + challenger) / 2, v3Box: (box + challenger) / 2 };
}

export const featuresSchema = z.object({
  tao_in: z.number(),
  spot_price: z.number(),
  moving_price: z.number(),
  spot_vs_moving_pct: z.number(),
  trailing_7d_return_pct: z.number(),
  trailing_7d_tao_flow_pct: z.number(),
  vol_to_pool_ratio: z.number(),
  age_days: z.number(),
  pool_tao_rank: z.number(),
  mp_rank_from_bottom: z.number(),
  total_dynamic_subnets: z.number(),
  is_prune_target: z.boolean(),
  est_short_apr_pct: z.number(),
  est_7d_carry_and_fee_pct: z.number(),
  owner_share_of_alpha_out_pct: z.number(),
  owner_stake_7d_change_pct: z.number().nullable(),
  basket_spot_tao: z.number(),
  basket_count: z.number(),
  basket_alpha_7d_change_pct: z.number().nullable(),
  top5_ck_alpha_share: z.number().nullable(),
  uid0_inc_share: z.number().nullable(),
  new_reg_7d_ratio: z.number().nullable(),
  ts_burn_share: z.number().nullable(),
  ts_recycle_share: z.number().nullable(),
  has_github: z.boolean(),
});

export type ShortingFeatures = z.infer<typeof featuresSchema>;

export const liveSubnetSchema = z.object({
  netuid: z.number().int().positive(),
  name: z.string(),
  block_now: z.number().int(),
  features: featuresSchema,
  gamma: z
    .object({
      effective_rate: z.union([z.number(), z.string()]).nullable().optional(),
      is_gamma_enabled: z.boolean().nullable().optional(),
    })
    .nullable(),
  scored_at: z.string().nullable().optional(),
  custom: scoreSchema,
  stock: scoreSchema,
});

export type LiveSubnetRow = z.infer<typeof liveSubnetSchema>;

export const replayOutcomeSchema = z.object({
  fwd_ret_7d_pct: z.number(),
  short_pnl_net_pct: z.number(),
  beats_carry: z.boolean(),
  drop_ge_10pct: z.boolean(),
  squeeze_ge_10pct: z.boolean(),
  actual_bin: z.string(),
});

export const replayRowSchema = z.object({
  id: z.string(),
  window: z.number().int(),
  block_now: z.number().int(),
  block_next: z.number().int(),
  netuid: z.number().int().positive(),
  name: z.string(),
  risk_tier: z.enum(['safe', 'elevated', 'danger']),
  features: featuresSchema,
  outcome: replayOutcomeSchema,
  custom: scoreSchema,
  stock: scoreSchema,
});

export type ReplayRow = z.infer<typeof replayRowSchema>;

export const stratificationBucketSchema = z.object({
  label: z.string(),
  n: z.number().int(),
  squeeze_rate: z.number(),
  drop10_rate: z.number(),
  mean_pnl: z.number(),
  worst_trade: z.number(),
});

export const showcaseSchema = z.object({
  meta: z.object({
    job_id: z.string(),
    model_id: z.string(),
    stock_model_id: z.string(),
    base_model: z.string(),
    tier: z.string(),
    train_minutes: z.number(),
    live_snapshot_block: z.number().int(),
    n_live_subnets: z.number().int(),
    n_replay_cases: z.number().int(),
    risk_cutoffs: z.object({
      q20: z.number(),
      q80: z.number(),
    }),
  }),
  bins: z.array(
    z.object({
      key: z.string(),
      lo: z.number(),
      hi: z.number(),
      desc: z.string(),
      mid: z.number(),
    }),
  ),
  stratification: z.array(stratificationBucketSchema),
  custom_report: z.record(z.string(), z.unknown()),
  baselines: z.record(z.string(), z.unknown()),
  live_subnets: z.array(liveSubnetSchema).min(1),
});

export type ShowcaseData = z.infer<typeof showcaseSchema>;

export type RiskTier = 'safe' | 'elevated' | 'danger';

export function classifyRiskTier(pSqueeze: number, cutoffs: { q20: number; q80: number }): RiskTier {
  if (pSqueeze <= cutoffs.q20) return 'safe';
  if (pSqueeze >= cutoffs.q80) return 'danger';
  return 'elevated';
}

export interface VerdictSummary {
  tier: RiskTier;
  badge: string;
  headline: string;
  subline: string;
}

export function buildVerdict(
  name: string,
  netuid: number,
  custom: ShortingScore,
  cutoffs: { q20: number; q80: number },
): VerdictSummary {
  const tier = classifyRiskTier(custom.p_squeeze10, cutoffs);
  const sq = (custom.p_squeeze10 * 100).toFixed(1);
  const dr = (custom.p_drop10 * 100).toFixed(1);
  if (tier === 'safe') {
    return {
      tier,
      badge: 'Safest 20% bucket',
      headline: `SN${netuid} ${name}: Low squeeze risk (${sq}% chance of a +10% 7d spike)`,
      subline: `Sits in the calmest quintile. On 444 held-out subnet-weeks, this tier squeezed ≥10% only 2.3% of the time (vs. 15.7% in the Danger 20%). Drop ≥10% estimate: ${dr}%.`,
    };
  }
  if (tier === 'danger') {
    return {
      tier,
      badge: 'Danger 20% · Squeeze trap',
      headline: `SN${netuid} ${name}: High volatility & squeeze trap (${sq}% squeeze, ${dr}% big-drop risk)`,
      subline: `Sits in the riskiest quintile. In held-out testing, this tier squeezed ≥10% at 15.7% (~7× the safest tier) and dropped ≥10% at 39.3%. High two-sided swing risk.`,
    };
  }
  return {
    tier,
    badge: 'Moderate risk · Middle 60%',
    headline: `SN${netuid} ${name}: Moderate 7-day swing risk (${sq}% squeeze, ${dr}% big-drop risk)`,
    subline: `Sits in the middle 60% of subnets. Held-out squeeze rate for this bucket was 4.5% (12 of 267 subnet-weeks).`,
  };
}

export interface WhyTag {
  text: string;
  kind: 'calm' | 'warn' | 'danger';
}

export function buildWhyTags(f: ShortingFeatures): WhyTag[] {
  const tags: WhyTag[] = [];
  if (f.tao_in < 1500) {
    tags.push({ text: `Thin pool (${Math.round(f.tao_in).toLocaleString('en-US')} TAO)`, kind: 'danger' });
  } else if (f.tao_in >= 20000) {
    tags.push({ text: `Deep pool (${Math.round(f.tao_in).toLocaleString('en-US')} TAO)`, kind: 'calm' });
  } else if (f.tao_in < 4000) {
    tags.push({ text: `Modest pool (${Math.round(f.tao_in).toLocaleString('en-US')} TAO)`, kind: 'warn' });
  }

  if (f.age_days < 45) {
    tags.push({ text: `Young subnet (${Math.round(f.age_days)}d old)`, kind: 'danger' });
  } else if (f.age_days >= 180) {
    tags.push({ text: `Seasoned (${Math.round(f.age_days)}d old)`, kind: 'calm' });
  }

  if (f.trailing_7d_return_pct >= 12) {
    tags.push({ text: `Hot 7d rally (+${f.trailing_7d_return_pct.toFixed(1)}%)`, kind: 'danger' });
  } else if (f.trailing_7d_return_pct <= -12) {
    tags.push({ text: `Heavy 7d selloff (${f.trailing_7d_return_pct.toFixed(1)}%)`, kind: 'warn' });
  }

  if (f.vol_to_pool_ratio >= 0.4) {
    tags.push({ text: `High churn (${f.vol_to_pool_ratio.toFixed(2)}× 7d vol/pool)`, kind: 'warn' });
  } else if (f.vol_to_pool_ratio <= 0.08) {
    tags.push({ text: `Low turnover (${f.vol_to_pool_ratio.toFixed(2)}× 7d vol/pool)`, kind: 'calm' });
  }

  if (f.top5_ck_alpha_share != null && f.top5_ck_alpha_share >= 0.6) {
    tags.push({ text: `Whale-heavy (top 5 hold ${(f.top5_ck_alpha_share * 100).toFixed(0)}%)`, kind: 'danger' });
  }

  if (f.owner_stake_7d_change_pct != null && f.owner_stake_7d_change_pct <= -15) {
    tags.push({ text: `Owner unstaked (${f.owner_stake_7d_change_pct.toFixed(0)}% 7d)`, kind: 'warn' });
  } else if (f.owner_stake_7d_change_pct != null && f.owner_stake_7d_change_pct >= 15) {
    tags.push({ text: `Owner adding (+${f.owner_stake_7d_change_pct.toFixed(0)}% 7d)`, kind: 'warn' });
  }

  if (f.uid0_inc_share != null && f.uid0_inc_share >= 0.5) {
    tags.push({ text: `High burn-UID (${(f.uid0_inc_share * 100).toFixed(0)}%)`, kind: 'warn' });
  }

  if (f.is_prune_target) {
    tags.push({ text: 'Lowest moving-price prune target', kind: 'danger' });
  }

  if (f.est_short_apr_pct >= 80) {
    tags.push({ text: `High short carry (${f.est_short_apr_pct.toFixed(0)}% APR)`, kind: 'warn' });
  }

  return tags.slice(0, 5);
}

export interface V502Simulation {
  notionalTao: number;
  coverMultiple: number;
  userCollateralTao: number;
  totalCustodyTao: number;
  carry7dTao: number;
  carry7dPct: number;
  maxLaunchCapTao: number;
  exceedsLaunchCap: boolean;
  expectedPnlTao: number;
  drop20PnlTao: number;
  squeeze30PnlTao: number;
  expectedRoePct: number;
}

export interface ShortSimulationOptions {
  maxShortSharePct?: number;
  liveCapRoomTao?: number;
  minNotionalTao?: number;
}

export function simulateV502Short(
  notionalTao: number,
  f: ShortingFeatures,
  custom: ShortingScore,
  coverMultiple = 4.0,
  opts?: ShortSimulationOptions,
): V502Simulation {
  const minNotional = opts?.minNotionalTao && opts.minNotionalTao > 0 ? opts.minNotionalTao : 10;
  const safeNotional = Math.max(minNotional, Math.min(10_000, Number.isFinite(notionalTao) ? notionalTao : 50));
  const totalCustodyTao = safeNotional * coverMultiple;
  const userCollateralTao = safeNotional * Math.max(0, coverMultiple - 1);
  const carry7dPct = f.est_7d_carry_and_fee_pct;
  const carry7dTao = (safeNotional * carry7dPct) / 100;
  const sharePct = opts?.maxShortSharePct && opts.maxShortSharePct > 0 ? opts.maxShortSharePct : 1.0;
  const maxLaunchCapTao = opts?.liveCapRoomTao != null ? opts.liveCapRoomTao : f.tao_in * (sharePct / 100);
  const expectedPnlTao = (safeNotional * custom.exp_short_pnl_pct) / 100;
  const drop20PnlTao = safeNotional * 0.2 - carry7dTao;
  const squeeze30PnlTao = -safeNotional * 0.3 - carry7dTao;
  const expectedRoePct = userCollateralTao > 0 ? (expectedPnlTao / userCollateralTao) * 100 : 0;

  return {
    notionalTao: safeNotional,
    coverMultiple,
    userCollateralTao,
    totalCustodyTao,
    carry7dTao,
    carry7dPct,
    maxLaunchCapTao,
    exceedsLaunchCap: safeNotional > maxLaunchCapTao,
    expectedPnlTao,
    drop20PnlTao,
    squeeze30PnlTao,
    expectedRoePct,
  };
}

export const simulateMainnetShort = simulateV502Short;

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (clean.length % 2 !== 0) throw new Error('Invalid hex length');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export interface LendingParams {
  endpoint: string;
  latency_ms: number;
  spec_version: number;
  transaction_version: number;
  is_shorting_enabled: boolean;
  is_longing_enabled: boolean;
  is_buy_longing_enabled: boolean;
  cover_multiple: number;
  max_short_share_pct: number;
  max_short_duration_blocks: number;
  max_short_duration_days: number;
  min_notional_tao: number;
  short_apr_floor_pct: number;
  short_apr_cap_pct: number;
  charge_interval_blocks: number;
  charge_interval_hours: number;
  long_dump_cover_pct: number;
  long_apr_floor_pct: number;
  long_apr_cap_pct: number;
}

export type TestnetParams = LendingParams;

export function decodeLendingParams(
  paramsHex: string,
  longParamsHex: string,
  meta: { endpoint: string; latency_ms: number; spec_version: number; transaction_version: number },
): LendingParams {
  const p = hexToBytes(paramsHex);
  const lp = hexToBytes(longParamsHex);
  if (p.byteLength < 37 || lp.byteLength < 22) {
    throw new Error('Unexpected pallet-lending params payload length');
  }
  const pv = new DataView(p.buffer, p.byteOffset, p.byteLength);
  const lpv = new DataView(lp.buffer, lp.byteOffset, lp.byteLength);

  const isShortOn = p[0] !== 0;
  const coverBps = pv.getUint32(1, true);
  const maxShortShareBps = pv.getUint32(5, true);
  const maxShortDur = pv.getUint32(9, true);
  const minNotionalRao = pv.getBigUint64(13, true);
  const aprBps = pv.getUint32(21, true);
  // yield_margin_bps sits at offset 25
  const rateCapBps = pv.getUint32(29, true);
  const chargeInterval = pv.getUint32(33, true);

  const isLongOn = lp[0] !== 0;
  const isBuyLongOn = lp[1] !== 0;
  const dumpCoverBps = lpv.getUint32(2, true);
  // max_long_share_bps at 6, max_long_dur at 10
  const longAprBps = lpv.getUint32(14, true);
  const longCapBps = lpv.getUint32(18, true);

  return {
    ...meta,
    is_shorting_enabled: isShortOn,
    is_longing_enabled: isLongOn,
    is_buy_longing_enabled: isBuyLongOn,
    cover_multiple: coverBps / 10_000,
    max_short_share_pct: maxShortShareBps / 100,
    max_short_duration_blocks: maxShortDur,
    max_short_duration_days: Number((maxShortDur / 7200).toFixed(2)),
    min_notional_tao: Number(minNotionalRao) / 1e9,
    short_apr_floor_pct: aprBps / 100,
    short_apr_cap_pct: rateCapBps / 100,
    charge_interval_blocks: chargeInterval,
    charge_interval_hours: Number(((chargeInterval * 12) / 3600).toFixed(2)),
    long_dump_cover_pct: dumpCoverBps / 100,
    long_apr_floor_pct: longAprBps / 100,
    long_apr_cap_pct: longCapBps / 100,
  };
}

export interface LendingMarket {
  netuid: number;
  exists: boolean;
  latency_ms: number;
  pool_tao?: number;
  pool_alpha?: number;
  spot_price?: number;
  synthetic_outstanding_alpha?: number;
  residual_alpha?: number;
  short_proceeds_total_tao?: number;
  cap_room_tao?: number;
  staker_yield_pct?: number;
  base_rate_pct?: number;
  est_7d_carry_pct?: number;
  long_lift_total_tao?: number;
  long_cap_room_tao?: number;
  long_base_rate_pct?: number;
  in_emission_set?: boolean;
  is_dissolving?: boolean;
}

export type TestnetMarket = LendingMarket;

function readU128LE(view: DataView, offset: number): bigint {
  const lo = view.getBigUint64(offset, true);
  const hi = view.getBigUint64(offset + 8, true);
  return (hi << BigInt(64)) | lo;
}

export function decodeLendingMarket(netuid: number, marketHex: string, latencyMs: number): LendingMarket {
  const raw = hexToBytes(marketHex);
  if (raw.byteLength === 0 || raw[0] === 0) {
    return { netuid, exists: false, latency_ms: latencyMs };
  }
  if (raw.byteLength < 95) {
    throw new Error('Unexpected LendingRuntimeApi_market payload length');
  }
  const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let off = 1;
  const poolTao = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const poolAlpha = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const spotRaw = readU128LE(v, off);
  const spotPrice = Number(spotRaw) / 2 ** 64;
  off += 16;
  const synthOut = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const residAlpha = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const shortProc = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const capRoom = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const stakerYieldBps = v.getUint32(off, true);
  off += 4;
  const baseRateBps = v.getUint32(off, true);
  off += 4;
  const longLift = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const longCapRoom = Number(v.getBigUint64(off, true)) / 1e9;
  off += 8;
  const longBaseBps = v.getUint32(off, true);
  off += 4;
  const inEmission = raw[off] !== 0;
  const isDissolving = raw[off + 1] !== 0;

  return {
    netuid,
    exists: true,
    latency_ms: latencyMs,
    pool_tao: Number(poolTao.toFixed(4)),
    pool_alpha: Number(poolAlpha.toFixed(4)),
    spot_price: Number(spotPrice.toFixed(6)),
    synthetic_outstanding_alpha: Number(synthOut.toFixed(4)),
    residual_alpha: Number(residAlpha.toFixed(4)),
    short_proceeds_total_tao: Number(shortProc.toFixed(4)),
    cap_room_tao: Number(capRoom.toFixed(4)),
    staker_yield_pct: Number((stakerYieldBps / 100).toFixed(2)),
    base_rate_pct: Number((baseRateBps / 100).toFixed(2)),
    est_7d_carry_pct: Number(((baseRateBps / 10_000) * (7 / 365) * 100).toFixed(3)),
    long_lift_total_tao: Number(longLift.toFixed(4)),
    long_cap_room_tao: Number(longCapRoom.toFixed(4)),
    long_base_rate_pct: Number((longBaseBps / 100).toFixed(2)),
    in_emission_set: inEmission,
    is_dissolving: isDissolving,
  };
}
