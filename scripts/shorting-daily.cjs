// Run via npm run shorting:daily. Store the data directory on durable storage.
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { pools, buildShortingState, WEEK } = require('../.private/test-build/shorting-state');
const { forecastSchema, forecastPicks, settle, swingInputs, swingQuestion } = require('../.private/test-build/shorting-ledger');
const {
  finalizedBlock, archiveHash, readAt, shortingRpcUrl, archiveRpcUrl, fetchMainnetMarket,
  shortingLiveConfig, callZilsModel,
} = require('../.private/test-build/shorting-server');

const dynamic = 'SubnetInfoRuntimeApi_get_all_dynamic_info';
const today = () => new Date().toISOString().slice(0, 10);
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
function write(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value) + '\n');
  fs.renameSync(tmp, file);
}

async function historicalPools(block) {
  const signal = AbortSignal.timeout(30_000);
  const hash = await archiveHash(block, signal);
  const all = pools(await readAt(archiveRpcUrl(), hash, signal)(dynamic));
  if (!all.length) throw new Error('Empty archive response');
  return { hash, all };
}

async function launchRound() {
  const snapshot = require('../data/shorting-showcase.json');
  const block = snapshot.meta.live_snapshot_block;
  const { hash, all } = await historicalPools(block);
  const rows = snapshot.live_subnets.map(row => {
    const pool = all.find(p => p.id === row.netuid);
    if (!pool || Math.abs(row.features.spot_price - pool.spot) > 0.00000051) throw new Error('Snapshot mismatch');
    return { ...row, registered: pool.registered, entry: pool.spot };
  });
  return forecastSchema.parse({ date: rows[0].scored_at.slice(0, 10), block, hash, rows, skipped: [] });
}

async function collect({ head, block }, signal) {
  const past = await archiveHash(block - WEEK, signal);
  if (past === head) throw new Error('Missing previous block');
  // Only read-only RPC calls may retry. A failed model request may already have been billed.
  async function rpc(url, options) {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) });
        if (attempt >= 2 || (res.status !== 429 && res.status < 500)) return res;
        await res.body?.cancel();
      } catch (err) {
        if (attempt >= 2 || signal.aborted) throw err;
      }
      await pause(5000 * (attempt + 1));
    }
  }
  const current = readAt(shortingRpcUrl(), head, signal, rpc);
  const previous = readAt(archiveRpcUrl(), past, signal, rpc);
  const all = pools(await current(dynamic));
  const before = pools(await previous(dynamic));
  if (!all.length || !before.length) throw new Error('Empty pool data');
  const candidates = all.filter(p => p.tao >= 500);
  const inputs = [], skipped = [];
  let index = 0;
  async function worker() {
    while (index < candidates.length) {
      const pool = candidates[index++];
      await pause(2800);
      signal.throwIfAborted();
      const netuid = pool.id;
      if (!before.some(p => p.id === netuid && p.registered === pool.registered && p.volume <= pool.volume)) {
        skipped.push({ netuid, reason: 'incomplete week' });
        continue;
      }
      try {
        const market = await fetchMainnetMarket(netuid, signal, rpc, head);
        if (!market.exists || market.is_dissolving) {
          skipped.push({ netuid, reason: 'inactive market' });
          continue;
        }
        const rec = await buildShortingState(netuid, block, current, previous, market);
        inputs.push({ rec, netuid, entry: pool.spot, registered: pool.registered });
      } catch (err) {
        console.warn('Read failed', netuid, err.message.slice(0, 140));
        skipped.push({ netuid, reason: 'chain read failed' });
      }
      if ((inputs.length + skipped.length) % 20 === 0) console.log('Collected', inputs.length, 'skipped', skipped.length);
    }
  }
  await Promise.all([worker(), worker()]);
  return { inputs: inputs.sort((a,b) => a.netuid - b.netuid), skipped };
}


// At $0.06/M the daily allowance is 2.5M billable input tokens. Reserve a
// conservative UTF-8 byte bound before each call, including failed requests.
function meter(date, send = fetch) {
  let reserved = 0, billed = 0, calls = 0;
  return {
    async send(url, options) {
      const size = Buffer.byteLength(options.body) + 512;
      if (date !== today() || reserved + size > 2_500_000) throw new Error('Daily budget exhausted');
      reserved += size;
      calls++;
      const res = await send(url, options);
      if (res.ok) {
        const usage = (await res.clone().json()).usage;
        const count = usage?.billable_input_tokens;
        if (!Number.isSafeInteger(count) || count < 1 || count > size) {
          reserved = 2_500_000;
          throw new Error('Unexpected billing meter');
        }
        billed += count;
      }
      return res;
    },
    usage: () => ({ calls, reserved, billed }),
  };
}

async function predict(input, cfg, send, challenger) {
  const { rec, ...pool } = input;
  const signal = AbortSignal.timeout(45_000);
  const ask = id => callZilsModel(cfg.endpoint, cfg.apiKey, id, rec, signal, send);
  const [custom, stock] = await Promise.all([ask(cfg.customModel), ask(cfg.stockModel)]);
  const { features, name, block_now } = rec;
  const row = { ...pool, features, name, block_now, custom, stock, gamma: null, scored_at: new Date().toISOString() };
  if (challenger) {
    const response = await send(cfg.endpoint, {
      method: 'POST', signal, redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({
        model: challenger, state: swingInputs(rec.features), questions: { 'subnet-swing10': swingQuestion },
      }),
    });
    if (!response.ok) throw new Error('Challenger unavailable');
    const result = await response.json();
    const probability = result.answers?.['subnet-swing10']?.noul;
    if (result.model !== challenger || typeof probability !== 'number' || !(probability >= 0 && probability <= 1)) {
      throw new Error('Invalid challenger result');
    }
    row.challenger = { model: result.model, probability };
  }
  return row;
}

async function priceCheck(endpoint) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || !url.pathname.endsWith('/v1/systemone')) throw new Error('Invalid scoring URL');
  const response = await fetch(new URL('./gamma/pricing', url), { redirect: 'error', signal: AbortSignal.timeout(15000) });
  const price = await response.json();
  if (!response.ok || price.currency !== 'USD' || price.inference?.usd_per_million_input_tokens !== '0.06'
    || price.inference.usd_per_million_output_tokens !== '0') throw new Error('Review pricing before scoring');
}

async function scoreDay(dir, date, origin, data, cfg, challenger) {
  await priceCheck(cfg.endpoint);
  const marker = path.join(dir, '.budget-' + date);
  // An exclusive marker survives process death and stops retries from billing the same day twice.
  fs.writeFileSync(marker, JSON.stringify(origin), { flag: 'wx', mode: 0o600 });
  const budget = meter(date);
  const rows = [];
  const { inputs, skipped } = data;
  const count = inputs.length + skipped.length;
  let consecutiveFailures = 0;
  for (const input of inputs) {
    try {
      rows.push(await predict(input, cfg, budget.send, challenger));
      consecutiveFailures = 0;
    } catch (error) {
      skipped.push({ netuid: input.netuid, reason: 'scoring failed' });
      console.warn('Scoring failed', input.netuid, error.status ?? error.name);
      if (++consecutiveFailures === 3) break;
    }
    if (rows.length && rows.length % 20 === 0) console.log('Scored', rows.length, budget.usage());
  }
  console.log(date, 'scored', rows.length, 'skipped', skipped.length, budget.usage());
  if (rows.length + skipped.length !== count || !rows.length) {
    throw new Error('Batch failed. Check the budget marker before any retry.');
  }
  return forecastSchema.parse({ date, block: origin.block, hash: origin.head, rows, skipped });
}

async function updateHistory(dir, height) {
  const dates = fs.readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse();
  const rounds = [];
  let latest;
  let failed = false;
  for (const file of dates) {
    const f = forecastSchema.parse(read(path.join(dir, file)));
    latest ??= f;
    const target = f.block + WEEK;
    const picksFile = path.join(dir, f.date + '.picks.json');
    const hasPicks = fs.existsSync(picksFile);
    if (!hasPicks && height < target && f.rows.every(r => r.challenger)) write(picksFile, forecastPicks(f));
    const resultFile = path.join(dir, f.date + '.settled.json');
    if (target <= height && !fs.existsSync(resultFile)) {
      try {
        if (hasPicks && !require('node:util').isDeepStrictEqual(read(picksFile), forecastPicks(f))) {
          throw new Error('Frozen picks differ from forecast');
        }
        const { hash, all } = await historicalPools(target);
        write(resultFile, { ...settle(f, target, all), hash, settled_at: new Date().toISOString() });
      } catch {
        console.error('Settlement pending for', target);
        failed = true;
      }
    }
    const result = fs.existsSync(resultFile) ? read(resultFile) : null;
    rounds.push({
      date: f.date, block: f.block, target, count: f.rows.length, skipped: f.skipped.length,
      hasPicks: fs.existsSync(picksFile), brierCount: result?.brierCount,
      scores: result?.scores ?? null, voids: result?.results.filter(r => r.outcome === null).length ?? 0,
    });
  }
  if (latest) write(path.join(dir, 'latest.json'), { latest, rounds });
  if (failed) process.exitCode = 1;
}

async function run(dir, cfg, challenger) {
  fs.mkdirSync(dir, { recursive: true });
  const date = today();
  const file = path.join(dir, date + '.json');
  const origin = await finalizedBlock(AbortSignal.timeout(30_000));
  const launchFile = path.join(dir, '2026-12-12.json');
  if (!fs.existsSync(launchFile)) write(launchFile, await launchRound());
  await updateHistory(dir, origin.block);
  if (fs.existsSync(file) || process.argv.includes('--settle-only')) return;
  if (!cfg.configured) throw new Error('Missing scoring configuration');
  if (fs.existsSync(path.join(dir, '.budget-' + date))) throw new Error('Existing scoring attempt. No second spend.');
  const data = await collect(origin, AbortSignal.timeout(15 * 60_000));
  if (!data.inputs.length || data.skipped.some(s => s.reason === 'chain read failed')) {
    throw new Error('Incomplete chain collection. No inference submitted.');
  }
  const f = await scoreDay(dir, date, origin, data, cfg, challenger);
  write(file, f);
  await updateHistory(dir, origin.block);
}

module.exports = { run, meter, updateHistory };
if (require.main === module) {
  run(process.env.SHORTING_DATA_DIR || '.private/shorting-data', shortingLiveConfig(), process.env.ZILS_SWING_MODEL)
    .catch(err => { console.error(err.message); process.exitCode = 1; });
}
