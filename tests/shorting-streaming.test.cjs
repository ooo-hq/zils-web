const { test } = require('node:test');
const assert = require('node:assert/strict');
const { streamSchema, matchedRows, liveRecord } = require('../.private/test-build/shorting-streaming.js');
const base = { date: '2026-12-16', block: 10000000, version: 104, backfill: true };
const latest = {
  ...base, created: null, origin: '0x'+'a'.repeat(64), picks: [1],
  rows: [1,2].map(id => ({ id, eligible: id===1, drop: .7, squeeze: .4, carry: .5, bands: Array(11).fill(1/11) })),
};
const data = {
  latest, history: [{ date: null, at: '2026-12-16T23:17:11Z', block: 9695580, steps: 104, version: 104 }],
  rounds: [{ ...base, score: null }],
};
test('V4 only joins the same forecast block, hash, membership and pool eligibility', () => {
  const stream = streamSchema.parse(data);
  const f = { ...base, hash: latest.origin, rows: [2,1].map(netuid => ({ netuid, features: { tao_in: netuid===1 ? 1000 : 999 } })) };
  const joined = matchedRows(stream, f);
  assert.equal(joined[0].subnet.netuid, 1);
  assert.equal(joined[0].move, 1);
  for (const patch of [{hash:'stale'},{date:'2026-12-17'},{block:10000001},{rows:f.rows.slice(1)}]) {
    assert.equal(matchedRows(stream, {...f,...patch}), null);
  }
  f.rows[0].features.tao_in = 1000;
  assert.equal(matchedRows(stream, f),null);
});
test('V4 rejects duplicate ids, incorrect picks, invalid bands and future training', () => {
  for (const patch of [
    { picks:[2] }, { rows:[latest.rows[0],latest.rows[0]] },
    { rows:[{...latest.rows[0],bands:Array(11).fill(.2)}] },
  ]) assert.equal(streamSchema.safeParse({...data,latest:{...latest,...patch}}).success,false);
  assert.equal(streamSchema.safeParse({...data,history:[{...data.history[0],block:base.block+1}]}).success,false);
});
test('V4 pools comparable scores by observed rows, skipping pending rounds and backfills', () => {
  const a={hits:2,evaluated:10,n:30,brier:.25};
  const b={hits:5,evaluated:8,n:10,brier:.5};
  assert.deepEqual(liveRecord([{score:a},{score:b},{score:null},{score:b,backfill:true}]),
    {hits:7,evaluated:18,n:40,loss:12.5});
});
