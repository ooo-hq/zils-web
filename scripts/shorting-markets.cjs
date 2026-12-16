// Hourly, read-only mainnet snapshots. No inference or account credentials.
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { pools } = require('../.private/test-build/shorting-state');
const { decodeLendingMarket } = require('../.private/test-build/shorting');
const { chainRpc, finalizedBlock, shortingRpcUrl } = require('../.private/test-build/shorting-server');
const { frameSchema, marketHistory } = require('../.private/test-build/shorting-markets');

function frame({ block, hash, time, raw, params, markets }) {
  if (!/^0x[0-9a-f]{74}$/i.test(params)) throw Error('Unexpected lending parameters');
  const bytes = Buffer.from(params.slice(2), 'hex');
  const rows = [];
  for (const pool of pools(raw)) {
    const hex = markets[pool.id];
    if (!/^0x(?:00|01[0-9a-f]{188})$/i.test(hex)) throw Error('Incomplete market snapshot');
    const m = decodeLendingMarket(pool.id, hex, 0);
    if (!m.exists || m.is_dissolving) continue;
    if (Math.abs(pool.tao - m.pool_tao) > 0.000051) throw Error('Inconsistent market depth');
    rows.push({
      id: pool.id, name: pool.name, registered: pool.registered, price: pool.spot, pool: pool.tao,
      proceeds: m.short_proceeds_total_tao, room: m.cap_room_tao,
    });
  }
  return frameSchema.parse({ block, hash, time, cap: bytes.readUInt32LE(5) / 100, enabled: bytes[0] === 1, rows });
}

async function collect() {
  const signal = AbortSignal.timeout(240000);
  const url = shortingRpcUrl();
  const { block, head: hash } = await finalizedBlock(signal);
  const rpc = (method, ...args) => chainRpc(url, method, [...args, hash], signal, fetch);
  const raw = await rpc('state_call', 'SubnetInfoRuntimeApi_get_all_dynamic_info', '0x');
  const params = await rpc('state_call', 'LendingRuntimeApi_params', '0x');
  const stamp = await rpc('state_getStorage', '0xf0c365c3cf59d671eb72da0e7a4113c49f1f0515f462cdcf84e0f1d6045dfcbb');
  if (!/^0x[0-9a-f]{16}$/i.test(stamp)) throw Error('Missing block time');
  const time = Number(Buffer.from(stamp.slice(2), 'hex').readBigUInt64LE());
  const markets = {};
  const ids = pools(raw).map(p => p.id);
  for (let offset = 0; offset < ids.length; offset += 4) {
    const calls = ids.slice(offset, offset + 4).map(id => ({
      jsonrpc: '2.0', id, method: 'state_call',
      params: ['LendingRuntimeApi_market', '0x' + Buffer.from([id & 255, id >> 8]).toString('hex'), hash],
    }));
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(url, { method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(calls) });
        if (!res.ok) throw Error('RPC status ' + res.status);
        const results = await res.json();
        for (const { id } of calls) {
          const hit = results.find(r => r.id === id);
          if (!hit?.result || hit.error) throw Error('Market RPC failed for SN' + id);
          markets[id] = hit.result;
        }
        break;
      } catch (err) {
        if (attempt >= 2 || signal.aborted) throw err;
        await pause(10000 * (attempt + 1));
      }
    }
    await pause(1550);
  }
  return frame({ block, hash, time, raw, params, markets });
}

function append(dir, next) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'markets.json');
  const frames = fs.existsSync(file) ? marketHistory.parse(JSON.parse(fs.readFileSync(file, 'utf8'))) : [];
  if (frames.at(-1)?.hash === next.hash) return;
  const data = marketHistory.parse([...frames, next].slice(-48));
  fs.writeFileSync(file + '.tmp', JSON.stringify(data) + '\n');
  fs.renameSync(file + '.tmp', file);
  console.log('Market snapshot', next.block, next.rows.length, 'markets');
}

module.exports = { frame, append };
if (require.main === module) {
  collect().then(next => append(process.env.SHORTING_DATA_DIR || '.private/shorting-data', next))
    .catch(e => { console.error(e.message); process.exitCode = 1; });
}
