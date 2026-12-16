import { featuresSchema, type LendingMarket } from './shorting';

export const WEEK = 50_400;
const round = (x: number, digits = 2) => Number(x.toFixed(digits));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const descending = (a: number, b: number) => b - a;

// SCALE layouts used by the shorting training data. Reject truncated or changed layouts.
class Scale {
  private data: Buffer;
  private pos = 0;

  constructor(hex: string) {
    if (!/^0x[0-9a-f]+$/i.test(hex) || hex.length % 2) throw new Error('Invalid SCALE bytes');
    this.data = Buffer.from(hex.slice(2), 'hex');
  }

  take(n: number) {
    if (!Number.isSafeInteger(n) || n < 0 || this.pos + n > this.data.length) throw new Error('Short SCALE payload');
    const bytes = this.data.subarray(this.pos, this.pos + n);
    this.pos += n;
    return bytes;
  }

  done() {
    if (this.pos !== this.data.length) throw new Error('Unexpected SCALE layout');
  }

  flag() {
    const value = this.take(1)[0];
    if (value > 1) throw new Error('Invalid SCALE flag');
    return value === 1;
  }

  compact() {
    const first = this.take(1)[0];
    switch (first & 3) {
      case 0: return first >> 2;
      case 1: return (first >> 2) + this.take(1)[0] * 64;
      case 2: return (first >> 2) + this.take(3).readUIntLE(0, 3) * 64;
      default: {
        const bytes = this.take(4 + (first >> 2));
        return bytes.reduceRight((v, b) => v * 256 + b, 0);
      }
    }
  }

  vec<T>(read: () => T) {
    const n = this.compact();
    if (n > this.data.length - this.pos) throw new Error('Invalid SCALE vector');
    return Array.from({ length: n }, read);
  }
}

export function pools(hex: string) {
  const r = new Scale(hex);
  const rows = r.vec(() => {
    if (!r.flag()) return null;
    const id = r.compact();
    r.take(32);
    const owner = r.take(32).toString('hex');
    const name = Buffer.from(r.vec(() => r.compact())).toString();
    r.vec(() => r.compact()); // token symbol
    for (let i = 0; i < 4; i++) r.compact(); // tempo, last step, elapsed blocks, emission
    const alphaIn = r.compact() / 1e9;
    const alphaOut = r.compact() / 1e9;
    const tao = r.compact() / 1e9;
    r.compact(); r.compact(); // alpha emissions
    const emission = r.compact() / 1e9;
    r.compact(); r.compact(); // pending emissions
    const volume = r.compact() / 1e9;
    const registered = r.compact();
    const [identity, github, , url, discord, description] = r.flag()
      ? Array.from({ length: 8 }, () => r.take(r.compact()).toString().trim())
      : [];
    const fixed = r.take(16);
    const moving = Number(fixed.readBigUInt64LE() + (fixed.readBigInt64LE(8) << 64n)) / 2 ** 32;
    return {
      id, owner, name: identity || name || `SN${id}`, alphaIn, alphaOut, tao, emission,
      volume, registered, moving, spot: tao / alphaIn,
      metadata: { has_github: !!github, has_url: !!url, has_discord: !!discord, description: (description || '').slice(0, 300) },
    };
  });
  r.done();
  return rows.filter(row => row !== null).filter(row => row.id > 0 && row.tao > 0 && row.alphaIn > 0);
}

function ownerStake(hex: string, id: number, owner: string) {
  const r = new Scale(hex);
  if (r.compact() !== 1 || r.take(32).toString('hex') !== owner) throw new Error('Wrong coldkey');
  let stake = 0, locked = 0;
  const others = new Set<number>();
  const n = r.compact();
  for (let i = 0; i < n; i++) {
    r.take(64);
    const subnet = r.compact();
    const amount = r.compact() / 1e9;
    const lock = r.compact() / 1e9;
    r.compact(); r.compact(); r.compact(); r.flag();
    if (subnet === id) {
      stake += amount;
      locked += lock;
    } else if (amount > 0) others.add(subnet);
  }
  r.done();
  return { stake, locked, others: others.size };
}

function baskets(hex: string, id: number) {
  const r = new Scale(hex);
  let alpha = 0, spot = 0, realizable = 0, count = 0;
  const n = r.compact();
  for (let i = 0; i < n; i++) {
    r.take(32 + 5 * 8); // hotkey and NAV, shares, deposit and redemption totals
    const holdings = r.compact();
    for (let j = 0; j < holdings; j++) {
      const entry = r.take(26);
      if (entry.readUInt16LE() !== id) continue;
      const amount = Number(entry.readBigUInt64LE(2)) / 1e9;
      alpha += amount;
      spot += Number(entry.readBigUInt64LE(10)) / 1e9;
      realizable += Number(entry.readBigUInt64LE(18)) / 1e9;
      if (amount > 0) count++;
    }
  }
  r.done();
  return { alpha, spot, realizable, count };
}

function metagraph(hex: string, id: number, owner: string, block: number) {
  const r = new Scale(hex);
  if (!r.flag() || r.compact() !== id) throw new Error('Missing subnet state');
  const n = r.compact();
  r.take(n * 32); // hotkeys
  const keys = r.vec(() => r.take(32).toString('hex'));
  const active = r.vec(() => r.flag());
  const permits = r.vec(() => r.flag());
  const numbers = () => r.vec(() => r.compact());
  const [, updated, emissions, , incentives, , , , registered, alpha, , stake] = Array.from({ length: 12 }, numbers);
  r.vec(numbers); // emission history
  r.done();
  if (!n || [keys, active, permits, updated, emissions, incentives, registered, alpha, stake].some(v => v.length !== n)) {
    throw new Error('Inconsistent subnet state');
  }
  const byKey = new Map<string, number>();
  keys.forEach((k, i) => byKey.set(k, (byKey.get(k) || 0) + alpha[i]));
  const balances = [...byKey.values()].sort(descending);
  const validators = stake.filter((_, i) => permits[i]).sort(descending);
  const inc = [...incentives].sort(descending);
  const total = sum(balances) || 1;
  const totalInc = sum(inc) || 1;
  const ownerShare = (xs: number[]) => round(sum(xs.filter((_, i) => keys[i] === owner)) / (sum(xs) || 1), 4);
  return {
    available: true, n_uids: n, unique_coldkeys: byKey.size,
    active_uid_ratio: round(active.filter(Boolean).length / n, 4),
    stale_uid_ratio: round(updated.filter(b => block - b > 7200).length / n, 4),
    new_reg_7d_ratio: round(registered.filter(b => b > block - WEEK).length / n, 4),
    n_validators: validators.length, nonzero_inc_miners: inc.filter(x => x > 0).length,
    top1_inc_share: round(inc[0] / totalInc, 4), top3_inc_share: round(sum(inc.slice(0, 3)) / totalInc, 4),
    uid0_inc_share: round(incentives[0] / totalInc, 4),
    owner_inc_share: ownerShare(incentives), owner_em_share: ownerShare(emissions),
    top1_ck_alpha_share: round(balances[0] / total, 4),
    top5_ck_alpha_share: round(sum(balances.slice(0, 5)) / total, 4),
    ck_alpha_hhi: round(sum(balances.map(x => (x / total) ** 2)), 4),
    val_top3_stake_share: round(sum(validators.slice(0, 3)) / (sum(validators) || 1), 4),
  };
}

type ReadState = (method: string, data?: string) => Promise<string>;

async function snapshot(read: ReadState, id: number, block: number) {
  const rows = pools(await read('SubnetInfoRuntimeApi_get_all_dynamic_info'));
  const pool = rows.find(s => s.id === id);
  if (!pool || pool.registered > block) throw new Error('No active pool');
  const subnet = Buffer.alloc(2);
  subnet.writeUInt16LE(id);
  const [stakes, holdings, graph] = await Promise.all([
    read('StakeInfoRuntimeApi_get_stake_info_for_coldkeys', '0x04' + pool.owner),
    read('BetaBasketRuntimeApi_get_all_validator_baskets'),
    read('SubnetInfoRuntimeApi_get_subnet_state', '0x' + subnet.toString('hex')),
  ]);
  return {
    rows, pool, owner: ownerStake(stakes, id, pool.owner), basket: baskets(holdings, id),
    graph: metagraph(graph, id, pool.owner, block),
  };
}

const change = (a: number, b: number) => b > 1e-6 ? round(Math.max(-500, Math.min(500, (a / b - 1) * 100))) : null;

export async function buildShortingState(
  id: number, block: number, current: ReadState, previous: ReadState, market: LendingMarket,
) {
  if (!market.exists || market.netuid !== id || market.base_rate_pct == null || market.is_dissolving) {
    throw new Error('No active lending market');
  }
  const [now, prev, pruneHex] = await Promise.all([
    snapshot(current, id, block),
    snapshot(previous, id, block - WEEK),
    current('SubnetInfoRuntimeApi_get_subnet_to_prune'),
  ]);
  const { rows, pool, owner, basket, graph } = now;
  if (pool.registered !== prev.pool.registered || pool.volume < prev.pool.volume) {
    throw new Error('No comparable week of history');
  }
  const prune = new Scale(pruneHex);
  const is_prune_target = prune.flag() && prune.take(2).readUInt16LE() === id;
  prune.done();
  const volume = pool.volume - prev.pool.volume;
  const rank = (by: (s: typeof pool) => number) => rows.sort((a, b) => by(a) - by(b)).indexOf(pool) + 1;
  const poolRank = rank(s => -s.tao);
  const movingRank = rank(s => s.moving);
  const age_days = round((block - pool.registered) / 7200, 1);
  const share = (amount: number) => pool.alphaOut > 0 ? round(amount / pool.alphaOut * 100, 3) : 0;
  const pool_and_price = {
    tao_in: round(pool.tao),
    alpha_out_to_in_ratio: round(pool.alphaOut / pool.alphaIn, 3),
    alpha_supply_pct_of_21m: round((pool.alphaIn + pool.alphaOut) / 210_000, 3),
    spot_vs_moving_pct: pool.moving > 0 ? round((pool.spot / pool.moving - 1) * 100) : 0,
    trailing_7d_return_pct: round((pool.spot / prev.pool.spot - 1) * 100),
    trailing_7d_tao_flow_pct: round((pool.tao / prev.pool.tao - 1) * 100),
    trailing_7d_volume_tao: round(volume),
    vol_to_pool_ratio: round(volume / pool.tao, 3),
    tao_in_emission: round(pool.emission, 6),
    est_short_apr_pct: market.base_rate_pct,
    // Same 0.10 percentage point fee assumption as training, using the chain's current APR.
    est_7d_carry_pct: round(market.base_rate_pct * 7 / 365 + 0.1, 3),
  };
  const owner_behavior = {
    owner_alpha_stake: round(owner.stake),
    owner_share_of_alpha_out_pct: share(owner.stake),
    owner_stake_7d_change_pct: pool.owner === prev.pool.owner ? change(owner.stake, prev.owner.stake) : null,
    owner_alpha_locked: round(owner.locked),
    owner_other_subnets_staked: owner.others,
  };
  const validator_baskets = {
    basket_spot_tao: round(basket.spot), basket_count: basket.count,
    basket_share_of_alpha_out_pct: share(basket.alpha),
    basket_alpha_7d_change_pct: change(basket.alpha, prev.basket.alpha),
    basket_slippage_pct: basket.spot > 0 ? round((1 - basket.realizable / basket.spot) * 100, 3) : 0,
  };
  const state = {
    subnet: {
      name: pool.name, netuid: id, age_days, pool_tao_rank: `${poolRank} of ${rows.length}`,
      dereg_rank_from_bottom: `${movingRank} of ${rows.length}`, is_prune_target,
    },
    pool_and_price, owner_behavior, validator_baskets,
    metagraph_and_whales: {
      ...graph, top5_ck_alpha_7d_delta: round(graph.top5_ck_alpha_share - prev.graph.top5_ck_alpha_share, 4),
    },
    // TaoStats history is not part of the chain snapshot.
    emission_splits: {
      available: false, burn_share: null, recycle_share: null, owner_share: null,
      miner_share: null, recycled_24h_tao: null, reg_cost_tao: null,
    },
    metadata: pool.metadata,
  };
  const features = featuresSchema.parse({
    ...pool_and_price, ...owner_behavior, ...validator_baskets, ...graph,
    spot_price: round(pool.spot, 6), moving_price: round(pool.moving, 6),
    age_days, pool_tao_rank: poolRank, mp_rank_from_bottom: movingRank, total_dynamic_subnets: rows.length,
    is_prune_target, est_7d_carry_and_fee_pct: pool_and_price.est_7d_carry_pct,
    ts_burn_share: null, ts_recycle_share: null, has_github: pool.metadata.has_github,
  });
  return { state, name: pool.name, features, block_now: block };
}
