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
  simulateV502Short,
  decodeLendingParams,
  decodeLendingMarket,
} = require('../.private/test-build/shorting.js');
const {
  shortingLiveConfig,
  checkRateLimit,
  scoreLiveSubnet,
} = require('../.private/test-build/shorting-server.js');

const showcaseRaw = JSON.parse(readFileSync(join(__dirname, '../data/shorting-showcase.json'), 'utf8'));
const liveStatesRaw = JSON.parse(readFileSync(join(__dirname, '../data/shorting-live-states.json'), 'utf8'));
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
});

test('SCALE decoders parse V502 pallet-lending params and empty/populated markets', () => {
  // Build synthetic V502 params payload: shorting=true, cover=40000, max_share=5000, dur=50400, min=10 TAO, apr=1800, margin=500, cap=20000, interval=1800
  const p = new ArrayBuffer(37);
  const pv = new DataView(p);
  pv.setUint8(0, 1);
  pv.setUint32(1, 40000, true);
  pv.setUint32(5, 5000, true);
  pv.setUint32(9, 50400, true);
  pv.setBigUint64(13, BigInt(10_000_000_000), true);
  pv.setUint32(21, 1800, true);
  pv.setUint32(25, 500, true);
  pv.setUint32(29, 20000, true);
  pv.setUint32(33, 1800, true);

  const lp = new ArrayBuffer(22);
  const lpv = new DataView(lp);
  lpv.setUint8(0, 0);
  lpv.setUint8(1, 0);
  lpv.setUint32(2, 10000, true);
  lpv.setUint32(6, 5000, true);
  lpv.setUint32(10, 50400, true);
  lpv.setUint32(14, 1800, true);
  lpv.setUint32(18, 20000, true);

  const toHex = (buf) => '0x' + Buffer.from(buf).toString('hex');
  const decoded = decodeLendingParams(toHex(p), toHex(lp), {
    endpoint: 'https://test.finney.opentensor.ai',
    latency_ms: 42,
    spec_version: 502,
    transaction_version: 3,
  });
  assert.equal(decoded.is_shorting_enabled, true);
  assert.equal(decoded.is_longing_enabled, false);
  assert.equal(decoded.cover_multiple, 4);
  assert.equal(decoded.max_short_duration_days, 7);
  assert.equal(decoded.min_notional_tao, 10);
  assert.equal(decoded.short_apr_floor_pct, 18);
  assert.equal(decoded.short_apr_cap_pct, 200);
  assert.equal(decoded.charge_interval_hours, 6);

  const noneMarket = decodeLendingMarket(99, '0x00', 12);
  assert.equal(noneMarket.exists, false);
});

test('shorting live server config never simulates when unconfigured and enforces rate limits', async () => {
  const before = { ...process.env };
  try {
    for (const k of Object.keys(process.env)) {
      if (/^(ZILS|FEZ)_(DECISION|SHORTING)_/.test(k)) delete process.env[k];
    }
    assert.equal(shortingLiveConfig().configured, false);
    await assert.rejects(
      scoreLiveSubnet(127, liveStatesRaw, new AbortController().signal, fetch, true),
      /not configured/,
    );

    process.env.ZILS_SHORTING_API_KEY = 'zils-test-key';
    const cfg = shortingLiveConfig();
    assert.equal(cfg.configured, true);
    assert.equal(cfg.endpoint, 'https://api.zils.ai/v1/systemone');

    const mockFetch = async (_url, opts) => {
      const req = JSON.parse(opts.body);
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

    const res = await scoreLiveSubnet(127, liveStatesRaw, new AbortController().signal, mockFetch, true);
    assert.equal(res.netuid, 127);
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
