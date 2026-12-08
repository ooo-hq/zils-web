const test = require('node:test');
const assert = require('node:assert/strict');
const { baseConfigSchema, channelSelection, baseComparison } = require('../.private/test-build/base-model.js');
const { jobSchema, trainingApi } = require('../.private/test-build/training.js');

// The live /v1/config shape on 7 Dec 2026: two channels, no pools catalog.
const stable = { id: 'd3-mini-4.5b-v1', name: 'd3-mini 4.5B', base: 'zils-ai/d3-mini-4.5b-v1', base_revision: 'b54402a963373cc44713f18c9596c580e31cc68b', max_input_tokens: 8192, inputs: { images: 4, video: true } };
const weekly = { id: 'd3-mini-4.5b-2026w49', name: 'z3-mini weekly soup 2026-w49', base: 'zils-ai/z3-mini-weekly', base_revision: '018bc1c8c93c4ce56070b927ce13a264f4077c55', max_input_tokens: 8192, inputs: { images: 4, video: true }, parent: { id: stable.id, base_revision: stable.base_revision } };
const live = () => baseConfigSchema.parse({ model: stable, channels: { stable, latest: weekly } });

test('a run on a weekly latest profile parses, so the run list still loads', async () => {
  const job = { id: '18dcd892-d67f-4c43-89c8-6d5d82c485b4', name: 'latest-w49-injection-screen', status: 'completed', model: { id: weekly.id, name: weekly.name, base: weekly.base, base_revision: weekly.base_revision } };
  assert.equal(jobSchema.parse(job).model.id, weekly.id);
  const listing = { jobs: [job] };
  const api = trainingApi('https://training.example', { supabase: 'https://storage.example' }, async () => 'fixture', async () => Response.json(listing));
  assert.deepEqual((await api.list()).jobs.map(j => j.id), [job.id]);
  for (const id of ['d3-mini-4.5b-2026w54', 'd3-mini-4.5b-latest', 'd3-lite-0.8b-2026w49']) {
    assert.equal(jobSchema.safeParse({ ...job, model: { ...job.model, id } }).success, false, id);
  }
});

test('without pools, stable keeps the default request and latest pins the weekly profile', () => {
  const config = live();
  assert.deepEqual(channelSelection(config, 'stable', 'text'), {});
  assert.deepEqual(channelSelection(config, 'latest', 'text'), { base_channel: 'latest', model: weekly.id });
  assert.equal(channelSelection(config, 'latest', 'images'), null, 'image models train on stable');
  assert.deepEqual(channelSelection(config, 'stable', 'images'), {});
  const noLatest = baseConfigSchema.parse({ model: stable, channels: { stable } });
  assert.equal(channelSelection(noLatest, 'latest', 'text'), null);
});

test('the comparison shows both bases from discovery and links each to its exact weights', () => {
  const rows = baseComparison(live());
  assert.equal(rows.stable.name, 'z3-mini 4.5B');
  assert.equal(rows.latest.name, 'z3-mini weekly soup 2026-w49');
  assert.equal(rows.stable.weightsUrl, `https://huggingface.co/zils-ai/d3-mini-4.5b-v1/tree/${stable.base_revision}`);
  assert.equal(rows.latest.weightsUrl, `https://huggingface.co/zils-ai/z3-mini-weekly/tree/${weekly.base_revision}`);
  assert.equal(rows.latest.weightsLabel, 'zils-ai/z3-mini-weekly at 018bc1c');
  assert.equal(rows.stable.inputTokens, 8192);
  assert.equal(rows.sameInput, true);
  // Nothing to compare: no latest channel, a pools catalog (its own picker), or a base outside the expected repos.
  assert.equal(baseComparison(baseConfigSchema.parse({ model: stable, channels: { stable } })), null);
  assert.equal(baseComparison(baseConfigSchema.parse({ model: stable, channels: { stable, latest: stable } })), null, 'one model under both names is no choice');
  const odd = baseConfigSchema.parse({ model: stable, channels: { stable, latest: { ...weekly, base: 'someone/else', base_revision: 'main' } } });
  assert.equal(baseComparison(odd).latest.weightsUrl, null);
});
