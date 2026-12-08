const { test } = require('node:test');
const assert = require('node:assert/strict');
const { TIERS, TIER_NAMES } = require('../.private/test-build/soup-tiers.js');
const { OFF_TIERS, withoutOffTiers, nextRound } = require('../.private/test-build/network-bodies.js');

// Owner, 6 Nov 2026: the flash pool is closed on validators; 9 Nov 2026: so is z3. Owner, 20 Nov 2026: both open
// on 22 Nov, so no tier is off the line and every committed body keeps its place.
test('no tier is off the line on /miners; the tier list is unchanged', () => {
  assert.deepEqual(OFF_TIERS, []);
  assert.equal(TIER_NAMES.includes('z3-flash'), true);
  assert.equal(TIER_NAMES.includes('z3'), true);
});

test('a body committed to flash or z3 stays in line', () => {
  const rows = [
    { uid: 1, tier: 'z3-flash', standing: 'in_line', line: { position: 1, limit: 4 } },
    { uid: 67, tier: 'z3', standing: 'in_line', line: { position: 1, limit: 2 } },
    { uid: 2, tier: 'z3-lite', standing: 'in_line', line: { position: 1, limit: 6 } },
  ];
  const shown = withoutOffTiers(rows);
  assert.deepEqual(shown, rows);
  assert.deepEqual(nextRound(shown).map(t => t.tier).sort(), ['z3', 'z3-flash', 'z3-lite']);
});

test('no tier says it opens later', () => {
  for (const tier of TIER_NAMES) assert.equal('later' in TIERS[tier], false, tier);
});

// ZIL-206: the validator publishes every tier's weekly soup to Hugging Face, tagged with the week id.
test('every tier names its published weekly soup repo', () => {
  assert.equal(TIERS['z3-mini'].weekly, 'zils-ai/z3-mini-weekly');
  assert.equal(TIERS['z3-lite'].weekly, 'zils-ai/z3-lite-weekly');
  assert.equal(TIERS['z3-flash'].weekly, 'zils-ai/z3-flash-weekly');
  assert.equal(TIERS['z3'].weekly, 'zils-ai/z3-weekly');
});

test('a week links to its tag in the weekly repo, and the repo is the latest week', () => {
  const { weeklyLink } = require('../.private/test-build/soup-tiers.js');
  assert.equal(weeklyLink('z3-mini', '2026-w49'), 'https://huggingface.co/zils-ai/z3-mini-weekly/tree/2026-w49');
  assert.equal(weeklyLink('z3-lite'), 'https://huggingface.co/zils-ai/z3-lite-weekly');
  assert.equal(weeklyLink('z3-flash', '2026-w51'), 'https://huggingface.co/zils-ai/z3-flash-weekly/tree/2026-w51');
  assert.equal(weeklyLink('z3'), 'https://huggingface.co/zils-ai/z3-weekly');
});
