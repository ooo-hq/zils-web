const { test } = require('node:test');
const assert = require('node:assert/strict');
const examples = require('../public/supersession-examples.json');
const { runSupersession, validateSupersessionInput } = require('../.private/test-build/supersession.js');

function mock(responses) {
  let i = 0;
  return async request => {
    const picks = responses[i++];
    const answers = {};
    for (const [qid, q] of Object.entries(request.questions)) {
      const pick = picks[qid];
      const probs = Object.fromEntries(Object.keys(q.criteria).map(k => [k, k === pick ? 1 : 0]));
      answers[qid] = { choice: pick, probabilities: probs };
    }
    return { answers, usage: { input_tokens: 10 } };
  };
}

test('supersession replays all 9 saved examples identically from recorded calls', async () => {
  assert.equal(examples.length, 9);
  for (const ex of examples) {
    let i = 0;
    const out = await runSupersession(ex.input.update, ex.input.records, async () => ex.run.calls[i++]);
    assert.equal(i, ex.run.calls.length, ex.name);
    assert.deepEqual(out.result, ex.expected, ex.name);
  }
});

test('supersession enforces safety invariants and validation boundaries', async () => {
  assert.throws(() => validateSupersessionInput('  ', 'r1'), /Enter a new update/);
  assert.throws(() => validateSupersessionInput('hi', Array(17).fill('row')), /at most 16/);

  const ignored = await runSupersession('My sister likes aisle seats.', ['Window seats.'], mock([{ intent: 'ignore' }]));
  assert.deepEqual(ignored.result, { action: 'ignore', targets: [], scope: null, keep_original: true });
  assert.equal(ignored.calls.length, 1);

  const rejectedCollision = await runSupersession(
    'Forget lid color.',
    ['Crate body is plastic.'],
    mock([{ intent: 'withdraw' }, { r1: 'same' }, { same_attribute: 'different_attribute' }]),
  );
  assert.deepEqual(rejectedCollision.result, { action: 'withdraw', targets: [], scope: null, keep_original: true });

  const dupWithdraw = await runSupersession(
    'Stop XLSX.',
    ['Export XLSX.', 'Monday 9am.', 'Attach XLSX.'],
    mock([
      { intent: 'withdraw' },
      { r1: 'same', r2: 'different', r3: 'same' },
      { same_attribute: 'same_attribute' },
      { same_attribute: 'same_attribute' },
      { scope: 'permanent' },
    ]),
  );
  assert.deepEqual(dupWithdraw.result, { action: 'withdraw', targets: ['r1', 'r3'], scope: 'permanent', keep_original: false });
});
