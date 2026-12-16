const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const {
  showcaseSchema,
  replayRowSchema,
  classifyRiskTier,
  buildVerdict,
  buildWhyTags,
  simulateMainnetShort,
  simulateV502Short,
  decodeLendingParams,
  decodeLendingMarket,
} = require('../.private/test-build/shorting.js');
const {
  MAINNET_RPC_URL,
  shortingLiveConfig,
  checkRateLimit,
  scoreLiveSubnet,
  fetchMainnetParams,
  fetchMainnetMarket,
} = require('../.private/test-build/shorting-server.js');

const showcaseRaw = JSON.parse(readFileSync(join(__dirname, '../data/shorting-showcase.json'), 'utf8'));
const allowed = new Set(showcaseRaw.live_subnets.map(r => r.netuid));
const replayRaw = JSON.parse(readFileSync(join(__dirname, '../public/shorting/replay-444.json'), 'utf8'));

test('shorting showcase dataset matches verified schema, 118 live subnets, and 7x squeeze stratification', () => {
  const data = showcaseSchema.parse(showcaseRaw);
  assert.equal(data.live_subnets.length, 118);
  assert.equal(data.meta.n_live_subnets, 118);
  assert.equal(data.meta.n_replay_cases, 444);
  assert.ok(data.meta.risk_cutoffs.q20 > 0 && data.meta.risk_cutoffs.q20 < data.meta.risk_cutoffs.q80);

  const sn127 = data.live_subnets.find((r) => r.netuid === 127);
  assert.ok(sn127, 'SN127 Zils must be present in live mainnet snapshot');
  assert.equal(sn127.name, 'Zils');

  const safest = data.stratification.find((b) => b.label.startsWith('Safest'));
  const danger = data.stratification.find((b) => b.label.startsWith('Danger'));
  assert.equal(safest.n, 88);
  assert.equal(safest.squeeze_rate, 2.3);
  assert.equal(danger.n, 89);
  assert.equal(danger.squeeze_rate, 15.7);
});

test('held-out replay archive contains all 444 future windows (w10..w13)', () => {
  assert.equal(replayRaw.rows.length, 444);
  const windows = new Set();
  for (const row of replayRaw.rows) {
    const parsed = replayRowSchema.parse(row);
    windows.add(parsed.window);
    assert.ok(parsed.window >= 10 && parsed.window <= 13);
  }
  assert.deepEqual([...windows].sort((a, b) => a - b), [10, 11, 12, 13]);
});

test('verdict, why-tags, and V502 simulator compute exact collateral and caps', () => {
  const data = showcaseSchema.parse(showcaseRaw);
  const sn127 = data.live_subnets.find((r) => r.netuid === 127);
  assert.equal(classifyRiskTier(0.01, data.meta.risk_cutoffs), 'safe');
  assert.equal(classifyRiskTier(0.05, data.meta.risk_cutoffs), 'elevated');
  assert.equal(classifyRiskTier(0.2, data.meta.risk_cutoffs), 'danger');

  const v = buildVerdict(sn127.name, sn127.netuid, sn127.custom, data.meta.risk_cutoffs);
  assert.match(v.headline, /SN127 Zils/);

  const tags = buildWhyTags(sn127.features);
  assert.ok(Array.isArray(tags) && tags.length <= 5);

  const sim = simulateV502Short(50, sn127.features, sn127.custom, 4.0);
  assert.equal(sim.totalCustodyTao, 200);
  assert.equal(sim.userCollateralTao, 150);
  assert.equal(sim.maxLaunchCapTao, sn127.features.tao_in * 0.01);
  assert.equal(sim.exceedsLaunchCap, 50 > sim.maxLaunchCapTao);

  const liveSim = simulateMainnetShort(20, sn127.features, sn127.custom, 4.0, {
    maxShortSharePct: 1.0,
    liveCapRoomTao: 13.58,
    minNotionalTao: 10,
  });
  assert.equal(liveSim.maxLaunchCapTao, 13.58);
  assert.equal(liveSim.exceedsLaunchCap, true);
});

test('SCALE decoders parse live Mainnet V506 pallet-lending payloads and RPC targets Finney mainnet', async () => {
  assert.equal(MAINNET_RPC_URL, 'https://entrypoint-finney.opentensor.ai');

  // Exact payloads captured from Bittensor Mainnet block 9,729,819 (specVersion 506)
  const mainnetParamsHex = '0x01409c000064000000e0c4000000e40b540200000008070000f4010000204e000008070000';
  const mainnetLongParamsHex = '0x00001027000064000000e0c4000008070000204e0000';

  const decoded = decodeLendingParams(mainnetParamsHex, mainnetLongParamsHex, {
    endpoint: MAINNET_RPC_URL,
    latency_ms: 42,
    spec_version: 506,
    transaction_version: 3,
  });
  assert.equal(decoded.is_shorting_enabled, true);
  assert.equal(decoded.is_longing_enabled, false);
  assert.equal(decoded.cover_multiple, 4);
  assert.equal(decoded.max_short_share_pct, 1);
  assert.equal(decoded.max_short_duration_days, 7);
  assert.equal(decoded.min_notional_tao, 10);
  assert.equal(decoded.short_apr_floor_pct, 18);
  assert.equal(decoded.short_apr_cap_pct, 200);
  assert.equal(decoded.charge_interval_hours, 6);

  const noneMarket = decodeLendingMarket(99, '0x00', 12);
  assert.equal(noneMarket.exists, false);

  const seenUrls = [];
  const mockRpc = async (url, opts) => {
    seenUrls.push(url);
    const body = JSON.parse(opts.body);
    if (body.method === 'state_getRuntimeVersion') {
      return new Response(JSON.stringify({ result: { specVersion: 506, transactionVersion: 3 } }), { status: 200 });
    }
    if (body.params[0] === 'LendingRuntimeApi_params') {
      return new Response(JSON.stringify({ result: mainnetParamsHex }), { status: 200 });
    }
    if (body.params[0] === 'LendingRuntimeApi_long_params') {
      return new Response(JSON.stringify({ result: mainnetLongParamsHex }), { status: 200 });
    }
    return new Response(JSON.stringify({ result: '0x00' }), { status: 200 });
  };

  const liveParams = await fetchMainnetParams(new AbortController().signal, mockRpc);
  assert.equal(liveParams.spec_version, 506);
  assert.equal(liveParams.max_short_share_pct, 1);
  assert.ok(seenUrls.every((u) => u === MAINNET_RPC_URL));

  const emptyMarket = await fetchMainnetMarket(127, new AbortController().signal, mockRpc);
  assert.equal(emptyMarket.exists, false);
});

// One pool and one UID at two distinct blocks, using mainnet SCALE field order.
const head = '0x' + 'ab'.repeat(32);
const previous = '0x' + 'cd'.repeat(32);
function mainnetFixture({ method, params }) {
  if (method === 'chain_getFinalizedHead') return head;
  if (method === 'chain_getHeader') {
    assert.deepEqual(params, [head]);
    return { number: '0x989680' };
  }
  if (method === 'chain_getBlockHash') {
    assert.deepEqual(params, [10_000_000 - 50_400]);
    return previous;
  }
  assert.equal(method, 'state_call');
  const [api, input, hash] = params;
  assert.ok(hash === head || hash === previous);
  const hex = b => b.toString('hex');
  const owner = 'aa'.repeat(32);
  const compactTao = amount => {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64LE(BigInt(amount) * 1_000_000_000n);
    return '13' + hex(buf);
  };
  switch (api) {
    case 'LendingRuntimeApi_market': {
      assert.equal(hash, head);
      assert.equal(input, '0x7f00');
      const buf = Buffer.alloc(95);
      buf[0] = 1;
      buf.writeBigUInt64LE(3000_000_000_000n, 1);
      buf.writeUInt32LE(3650, 69);
      return '0x' + hex(buf);
    }
    case 'SubnetInfoRuntimeApi_get_subnet_to_prune': return '0x017f00';
    case 'SubnetInfoRuntimeApi_get_all_dynamic_info':
      return '0x0401fd01' + '00'.repeat(32) + owner + '00'.repeat(6)
        + compactTao(1000) + compactTao(2000) + compactTao(hash === head ? 3000 : 2000)
        + '00'.repeat(5) + compactTao(hash === head ? 1300 : 1000) + '0400' + '00'.repeat(16);
    case 'StakeInfoRuntimeApi_get_stake_info_for_coldkeys':
      assert.equal(input, '0x04' + owner);
      return '0x04' + owner + '04' + '00'.repeat(64) + 'fd01' + compactTao(hash === head ? 400 : 500) + '00'.repeat(5);
    case 'BetaBasketRuntimeApi_get_all_validator_baskets': return '0x00';
    case 'SubnetInfoRuntimeApi_get_subnet_state':
      assert.equal(input, '0x7f00');
      return '0x01fd0104' + '00'.repeat(32) + '04' + owner + '04010401' + '0404'.repeat(12) + '00';
    default: throw new Error('Unexpected RPC method');
  }
}

test('shorting live server config never simulates when unconfigured and enforces rate limits', async () => {
  const before = { ...process.env };
  try {
    for (const k of Object.keys(process.env)) {
      if (/^(ZILS|FEZ)_(DECISION|SHORTING)_/.test(k)) delete process.env[k];
    }
    assert.equal(shortingLiveConfig().configured, false);
    await assert.rejects(
      scoreLiveSubnet(127, allowed, new AbortController().signal, fetch, true),
      /not configured/,
    );

    process.env.ZILS_SHORTING_API_KEY = 'zils-test-key';
    const cfg = shortingLiveConfig();
    assert.equal(cfg.configured, true);
    assert.equal(cfg.endpoint, 'https://api.zils.ai/v1/systemone');

    const requests = [];
    const mockFetch = async (_url, opts) => {
      const req = JSON.parse(opts.body);
      if (req.method) {
        assert.equal(opts.headers.Authorization, undefined);
        return Response.json({ result: mainnetFixture(req) });
      }
      requests.push(req);
      return new Response(
        JSON.stringify({
          model: req.model,
          usage: { input_tokens: 3800 },
          answers: {
            'subnet-short-return-band': {
              choice: 'm1_p1',
              probabilities: {
                lt_m20: 0.02, m20_m14: 0.03, m14_m10: 0.05, m10_m6: 0.1,
                m6_m3: 0.15, m3_m1: 0.2, m1_p1: 0.25, p1_p3: 0.08,
                p3_p6: 0.05, p6_p10: 0.03, gt_p10: 0.04,
              },
            },
            'subnet-short-beats-carry': { noul: 0.55 },
            'subnet-short-drop10': { noul: 0.1 },
            'subnet-short-squeeze10': { noul: 0.04 },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await scoreLiveSubnet(127, allowed, new AbortController().signal, mockFetch, true);
    assert.equal(res.netuid, 127);
    assert.equal(res.block_now, 10_000_000);
    assert.equal(res.features.tao_in, 3000);
    assert.equal(res.features.trailing_7d_return_pct, 50);
    assert.equal(res.features.vol_to_pool_ratio, 0.1);
    assert.equal(res.features.est_7d_carry_and_fee_pct, 0.8);
    assert.equal(res.features.is_prune_target, true);
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[0].state, requests[1].state);
    assert.equal(requests[0].state.pool_and_price.tao_in, 3000);
    assert.equal(requests[0].state.owner_behavior.owner_stake_7d_change_pct, -20);
    assert.equal(requests[0].state.emission_splits.available, false);
    const cached = await scoreLiveSubnet(127, allowed, AbortSignal.timeout(1000), mockFetch);
    assert.equal(cached.cached, true);
    const noHistory = async (url, opts) => JSON.parse(opts.body).method === 'chain_getBlockHash'
      ? Response.json({ result: null }) : mockFetch(url, opts);
    await assert.rejects(scoreLiveSubnet(127, allowed, AbortSignal.timeout(1000), noHistory, true), /7-day mainnet data/);
    assert.equal(requests.length, 2, 'a forced refresh must never score stale data');
    assert.equal(res.cached, false);
    assert.equal(res.custom.p_squeeze10, 0.04);
    assert.equal(res.stock.p_drop10, 0.1);

    const ip = '198.51.100.77';
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 12; i++) assert.equal(checkRateLimit(ip, t0 + i).allowed, true);
    assert.equal(checkRateLimit(ip, t0 + 100).allowed, false);
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in before)) delete process.env[k];
    Object.assign(process.env, before);
  }
});

test('next.config.mjs rewrites shorting.zils.ai root to /shorting in beforeFiles', async () => {
  const cfg = (await import('../next.config.mjs')).default;
  const rw = await cfg.rewrites();
  assert.ok(Array.isArray(rw.beforeFiles));
  const hit = rw.beforeFiles.find(
    (r) => r.source === '/' && r.destination === '/shorting' && r.has?.some((h) => h.type === 'host' && h.value === 'shorting.zils.ai'),
  );
  assert.ok(hit, 'shorting.zils.ai host rewrite must be registered in beforeFiles');
});

test('settlement freezes picks, checks exact horizon and voids missing or recycled IDs', () => {
  const { settle, forecastSchema } = require('../.private/test-build/shorting-ledger.js');
  const rows = Array.from({ length: 22 }, (_, index) => ({
    ...showcaseRaw.live_subnets[0], netuid: index + 1, block_now: 100000, registered: 42, entry: 100,
    features: { ...showcaseRaw.live_subnets[0].features, tao_in: index === 21 ? 999 : 1000, vol_to_pool_ratio: 22 - index },
    challenger: { model: 'test', probability: index / 22 },
  }));
  const f = forecastSchema.parse({ date: '2026-12-16', block: 100000, hash: head, rows, skipped: [] });
  const closing = rows.slice(1).map(r => ({
    id: r.netuid, registered: r.netuid === 2 ? 99 : 42,
    spot: ({ 3: 110, 4: 90, 5: 109.999, 21: 88 })[r.netuid] ?? 100,
  }));
  assert.throws(() => settle(f, 150399, closing), /exact/);
  assert.throws(() => settle(f, 150401, closing), /exact/);
  const { scores, results } = settle(f, 150400, closing);
  assert.deepEqual(results.slice(0, 5).map(r => r.outcome), [null, null, true, true, false]);
  const decimal = { ...f, rows: [{ ...rows[2], entry: 0.01 }] };
  assert.equal(settle(decimal, 150400, [{ id: 3, registered: 42, spot: 0.011 }]).results[0].outcome, true);
  const turnover = scores.find(s => s.name === 'turnover');
  assert.equal(turnover.hits, 2);
  assert.equal(turnover.evaluated, 18);
  assert.equal(turnover.picks.includes(21), false);
  const swing = scores.find(s => s.name === 'challenger');
  assert.equal(swing.hits, 3);
  assert.equal(swing.evaluated, 19);
  assert.equal(swing.picks.includes(22), false);
  assert.throws(() => forecastSchema.parse({ ...f, rows: [rows[0], rows[0]] }));
});

test('the daily meter reserves failed calls, stops at $0.15 and refuses stale dates', async () => {
  const { meter } = require('../scripts/shorting-daily.cjs');
  let calls = 0;
  const fail = async () => { calls++; throw new Error('network'); };
  const budget = meter(new Date().toISOString().slice(0, 10), fail);
  await assert.rejects(budget.send('', { body: 'X'.repeat(2500000 - 512) }), /network/);
  await assert.rejects(budget.send('', { body: 'X' }), /budget/);
  await assert.rejects(meter('2000-01-01', fail).send('', { body: 'X' }), /budget/);
  assert.equal(calls, 1);
  assert.equal(budget.usage().reserved, 2500000);
});

test('a future block leaves the day pending, then exact-block settlement is idempotent', async t => {
  const { updateHistory } = require('../scripts/shorting-daily.cjs');
  const { mkdtempSync, writeFileSync, existsSync, rmSync } = require('node:fs');
  const dir = mkdtempSync(join(require('node:os').tmpdir(), 'shorting-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const record = { date: '2026-12-16', hash: head, block: 10_000_000, skipped: [], rows: [{
    ...showcaseRaw.live_subnets[0], block_now: 10_000_000, netuid: 127, registered: 1, entry: 2,
    challenger: { model: 'test', probability: 0.5 },
  }] };
  const file = join(dir, record.date + '.json');
  const result = join(dir, record.date + '.settled.json');
  writeFileSync(file, JSON.stringify(record));
  const mock = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (body.method === 'chain_getBlockHash') {
      assert.deepEqual(body.params, [10_050_400]);
      return Response.json({ result: head });
    }
    return Response.json({ result: mainnetFixture(body) });
  });
  await updateHistory(dir, 10_050_399);
  assert.equal(mock.mock.callCount(), 0);
  assert.equal(existsSync(result), false);
  const picks = join(dir, record.date + '.picks.json');
  const frozen = readFileSync(picks, 'utf8');
  assert.ok(JSON.parse(frozen).selections.some(s => s.name === 'v3Box'));
  await updateHistory(dir, 10_050_400);
  assert.equal(readFileSync(picks, 'utf8'), frozen);
  const feed = require('../.private/test-build/shorting-ledger').feedSchema.parse(JSON.parse(readFileSync(join(dir, 'latest.json'))));
  assert.ok(feed.rounds[0].scores.some(s => s.name === 'v3'));
  await updateHistory(dir, 10_050_401);
  assert.equal(JSON.parse(readFileSync(result)).results[0].return_pct, 50);
  assert.equal(mock.mock.callCount(), 2);
  assert.deepEqual(JSON.parse(readFileSync(file)), record);
});

test('V3 averages the two tails with Swing, V3 Box uses return bands, and both exclude voids from Brier', () => {
  const { forecastPicks, settle } = require('../.private/test-build/shorting-ledger');
  const base = showcaseRaw.live_subnets[0];
  const rows = [2, 1, 3, 4].map(netuid => ({
    ...base, netuid, registered: 1, entry: 10,
    features: { ...base.features, tao_in: netuid === 4 ? 999 : 1000 },
    custom: { ...base.custom, p_drop10: 0.125, p_squeeze10: 0.125, p_box_drop10: 0.375, p_box_squeeze10: 0.375 },
    challenger: { model: 'test', probability: 0.75 },
  }));
  const f = { rows, block: 1 };
  const { predictions, selections } = forecastPicks(f);
  assert.equal(predictions[0].v3, 0.5);
  assert.equal(predictions[0].v3Box, 0.75);
  assert.deepEqual(selections.find(s => s.name === 'v3').picks, [1, 2, 3]);
  const { scores, brierCount } = settle(f, 50401, [{ id: 1, registered: 1, spot: 11 }, { id: 2, registered: 1, spot: 10 }]);
  assert.equal(brierCount, 2);
  assert.equal(scores.find(s => s.name === 'v3').brier, 0.5);
  assert.equal(scores.find(s => s.name === 'v3Box').brier, 0.625);
  assert.equal(scores.find(s => s.name === 'turnover').brier, null);
  delete rows[0].challenger;
  assert.deepEqual(forecastPicks(f).selections.map(s => s.name), ['custom', 'stock', 'turnover']);
});

test('market collector rejects partial reads and preserves block order on reruns', t => {
  const { frame, append } = require('../scripts/shorting-markets.cjs');
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'short-market-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const get = (api, data) => mainnetFixture({ method: 'state_call', params: [api, data, head] });
  const input = { block: 200, hash: head, time: 123456, raw: get('SubnetInfoRuntimeApi_get_all_dynamic_info','0x'),
    params: '0x01409c0000f4010000e0c4000080b2e60e0000000008070000f4010000204e000008070000',
    markets: { 127: get('LendingRuntimeApi_market','0x7f00') } };
  assert.throws(() => frame({ ...input, markets: {} }), /Incomplete/);
  const snapshot = frame(input);
  assert.equal(snapshot.cap, 5);
  assert.equal(snapshot.rows[0].room, 0);
  append(dir, snapshot);
  append(dir, snapshot);
  assert.throws(() => append(dir, { ...snapshot, block: 199, hash: previous }));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'markets.json'))), [snapshot]);
});

test('market rankings exclude future forecasts, recycled IDs and unscored markets', () => {
  const { compareMarkets } = require('../.private/test-build/shorting-markets');
  const rows = Array.from({ length: 22 }, (_, i) => ({ id: i+1, registered: 4, pool: 2000, price: 10, proceeds: i }));
  const frames = [{ block: 8, rows: rows.map(r => ({ ...r, proceeds: 0, price: 8 })) }, { block: 10, rows }];
  const forecast = { block: 9, rows: rows.map(r => ({ netuid: r.id, registered: r.id === 22 ? 1 : 4, custom: { p_drop10: 1-r.id/100 } })) };
  assert.ok(compareMarkets(frames, 0, forecast).every(r => r.drop === null));
  const now = compareMarkets(frames, 1, forecast);
  assert.equal(now[21].group, 'unscored');
  assert.equal(now[20].group, 'market');
  assert.equal(now[0].group, 'model');
  assert.equal(now[19].group, 'both');
  assert.equal(now[1].first, true);
  assert.equal(now[1].move, 25);
  frames[0].rows[1].registered = 3;
  assert.equal(compareMarkets(frames, 1)[1].move, null);
});
