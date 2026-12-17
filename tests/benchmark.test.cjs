const { test } = require('node:test');
const assert = require('node:assert/strict');
const data = require('../public/structured-decisions.json');

test('structured results have consistent scopes and finite scores, without placeholders', () => {
  assert.equal(new Set(data.map(d => d.name)).size, data.length);
  assert.deepEqual(new Set(data.map(d => d.track)), new Set(['Choice', 'Span', 'Box', 'Match', 'Supersession', 'Keep']));
  for (const d of data) {
    assert.ok(d.rows.length && Number.isInteger(d.cases) && d.cases > 0);
    assert.ok(d.scope && d.notes && d.source);
    for (const r of d.rows) {
      assert.ok(Number.isFinite(r.score) && r.score >= 0 && r.score <= 1);
      assert.ok(Number.isFinite(r.secondary) && r.secondary >= 0);
      assert.ok(Number.isInteger(r.runs) && r.runs > 0);
    }
  }
  assert.equal(data.find(d => d.name === 'Banking77').cases, 1500);
  assert.equal(data.find(d => d.name === 'Everyday objects').cases, 13);
  assert.equal(data.find(d => d.name === 'Column mapping').scope, 'Synthetic pilot');
});

test('additional comparisons keep different test samples and metrics separate', () => {
  const sets = Object.fromEntries(data.map(d => [d.name, d]));
  const shared = sets['Banking77 · shared cases'];
  assert.equal(shared.cases, 1497);
  assert.equal(shared.secondary, 'Macro F1');
  assert.equal(shared.rows.find(r => r.model === 'GPT-6.1 Sol').secondary, 0.858);
  assert.equal(sets.Banking77.secondary, 'Brier loss');
  assert.equal(sets.ABCD.cases, 451);
  assert.equal(sets['ABCD · 500 actions'].cases, 500);
  assert.equal(sets['VisA defects'].cases, 122);
  assert.equal(sets['Synthetic shapes'].cases, 100);
  assert.equal(sets['Evidence sentences'].rows.length, 2);
  assert.equal(sets['Contact details'].rows.length, 3);
});

test('the benchmark host shares the app without changing the main site root', async () => {
  const { default: config } = await import('../next.config.mjs');
  const rules = (await config.rewrites()).beforeFiles.filter(r => r.destination === '/benchmark');
  assert.equal(rules.length, 1);
  const [rule] = rules;
  assert.equal(rule.source, '/');
  assert.equal(rule.has[0].type, 'host');
  const host = new RegExp('^' + rule.has[0].value + '$');
  assert.ok(host.test('benchmark.zils.ai'));
  for (const other of ['zils.ai', 'shorting.zils.ai', 'benchmark-zils.ai']) assert.ok(!host.test(other));
});

test('stress results pair every level with its original cases and only include measured models', () => {
  const stress = require('../public/decision-stress.json');
  assert.deepEqual(stress.map(d => d.cases), [1500, 40, 40, 40]);
  for (const d of stress) {
    assert.equal(d.changes.length, 4);
    assert.equal(d.models.length, d.name === 'Evidence sentences' ? 1 : 2);
    for (const m of d.models) {
      assert.equal(m.levels.length, 4);
      const original = m.levels[0];
      assert.equal(original.lost + original.gained, 0);
      if (d.absent) {
        const pilot = data.find(group => group.name === d.name).rows.find(row => row.model === m.name);
        assert.ok(Math.abs(pilot.score - original.score) < 0.00051);
      }
      for (const r of m.levels) {
        for (const value of [r.score, r.secondary]) assert.ok(value >= 0 && value <= 1);
        for (const count of [r.lost, r.gained]) assert.ok(Number.isInteger(count) && count >= 0);
        assert.ok(r.lost + r.gained <= d.cases);
        if (d.absent) {
          assert.ok(Number.isInteger(r.falseAnswers) && r.falseAnswers >= 0 && r.falseAnswers <= d.absent);
        } else {
          assert.equal(r.falseAnswers, null);
          assert.equal(Math.round((original.score - r.score) * d.cases), r.lost - r.gained);
        }
      }
    }
  }
  assert.deepEqual(stress[0].controls.map(r => r.topUps), [1437, 2, 2]);
});

test('paired results distinguish coverage, total accuracy, and estimated inference spend', () => {
  const { choice, span, box, match, stress, study } = require('../public/paired-decisions.json');
  assert.equal(choice.cases, 3076);
  assert.equal(study.length, 6);
  for (const r of study) {
    assert.equal(r.verdict, r.high < 0 ? 'win' : r.low > 0 ? 'loss' : 'tie');
    assert.ok(Math.abs(r.difference - (r.zils - r.opus)) < 0.00011);
  }
  const zils = choice.rows.find(r => r.name === 'Zils z3-mini · labels');
  assert.equal(zils.correct, 2884);
  for (const model of [...choice.rows, choice.fallback]) {
    if (model.name.startsWith('MiniLM')) {
      assert.equal(model.usdPer1000Correct, null);
    } else {
      assert.ok(Math.abs(model.estimatedUSD * 1000 / model.correct - model.usdPer1000Correct) < 0.000051);
    }
  }
  assert.equal(choice.fallback.correct, zils.correct - choice.fallback.spoiled + choice.fallback.corrected);
  assert.equal(choice.fallback.deferred + choice.automatic[0].accepted, choice.cases);
  for (const r of choice.automatic) {
    assert.ok(r.calibrationCorrect / r.calibrationKept >= 0.99);
    assert.ok(r.errors / r.accepted > 0.01);
  }
  assert.deepEqual(box.map(d => d.cases), [122, 100]);
  assert.equal(match.cases, 24);
  assert.equal(stress.cases, 77);
  assert.deepEqual(stress.rows.map(r => r.levels.map(l => l.correct)), [[70, 68, 67, 66], [69, 56, 20, 8], [68, 65, 22, 1]]);
  assert.equal(span.cases, 40);
  for (const model of span.rows) {
    assert.equal(model.levels.length, 4);
    for (const r of model.levels) {
      assert.ok(Math.abs(2 * r.matched / (span.cases - span.empty + r.predicted) - r.f1) < 0.000001);
      assert.ok(r.falseAnswers <= span.empty && r.exact + r.falseAnswers <= span.cases);
      assert.ok(r.p50 > 0 && r.p95 >= r.p50);
    }
  }
  for (const model of stress.rows) {
    assert.equal(model.levels.length, 4);
    assert.ok(model.levels.every(r => Number.isInteger(r.correct) && r.correct <= stress.cases));
  }
});

test('agent results keep trace replay, negative cases and executable repairs separate', () => {
  const task = name => data.find(d => d.name === name);
  const keep = task('Tool output');
  assert.equal(keep.cases, 22);
  assert.deepEqual(keep.rows.map(r => Math.round(r.score * keep.cases)), [8, 7, 8, 7, 10, 7]);
  const repairs = task('Python repairs');
  assert.equal(repairs.cases, 16);
  assert.equal(repairs.scope, 'Synthetic pilot');
  assert.deepEqual(repairs.rows.map(r => Math.round(r.score * repairs.cases)), [16, 4, 10, 15, 15, 16, 16]);
  assert.equal(repairs.rows.find(r => r.model === 'd3-mini Q4').secondary, 4458 + 11353);
  const match = task('MCP arguments');
  assert.equal(match.cases, 178);
  assert.deepEqual(match.rows.map(r => Math.round(r.score * match.cases)), [76, 101, 46, 95]);
  assert.deepEqual(match.rows.map(r => r.secondary), [44, 37, 1, 37]);
});

test('Keep separates evidence from the subset with paired issue descriptions', () => {
  const counts = (name, n) => {
    const set = data.find(d => d.name === name);
    assert.equal(set.track, 'Keep');
    assert.equal(set.cases, n);
    return set.rows.map(r => Math.round(r.score * n));
  };
  assert.deepEqual(counts('Evidence lines', 401), [230, 207, 140, 95, 91, 81]);
  assert.deepEqual(counts('Adapter training', 148), [46, 39, 41, 50, 19, 20, 14, 18]);
  assert.deepEqual(counts('Agent intent', 226), [125, 105, 51, 50, 46, 15]);
});

test('Supersession separates atomic WikiFactDiff, blind memory and raw-chat LongMemEval boundary', () => {
  const wf = data.find(d => d.name === 'WikiFactDiff · atomic updates');
  assert.equal(wf.track, 'Supersession');
  assert.equal(wf.cases, 100);
  assert.equal(wf.rows.find(r => r.model === 'Zils d3-mini').score, 0.85);
  assert.equal(wf.rows.find(r => r.model === 'Zils d3-mini').secondary, 8);
  assert.equal(wf.rows.find(r => r.model === 'Opus 5.5').score, 0.89);
  assert.equal(wf.rows.find(r => r.model === 'MiniLM').score, 0.10);
  const mem = data.find(d => d.name === 'Memory histories · blind');
  assert.equal(mem.cases, 150);
  assert.equal(Math.round(mem.rows.find(r => r.method.includes('v2')).score * 150), 148);
  assert.equal(mem.rows.find(r => r.method.includes('v2')).secondary, 0);
  const lme = data.find(d => d.name === 'LongMemEval · raw chat');
  assert.equal(lme.cases, 68);
  assert.equal(Math.round(lme.rows.find(r => r.model === 'Zils d3-mini').score * 68), 42);
  assert.equal(lme.rows.find(r => r.model === 'Zils d3-mini').secondary, 14);
  const sgd = data.find(d => d.name === 'SGD · 500 raw corrections');
  assert.equal(sgd.track, 'Supersession');
  assert.equal(sgd.cases, 500);
  assert.equal(Math.round(sgd.rows.find(r => r.model === 'Zils d3-mini').score * 500), 385);
  assert.equal(sgd.rows.find(r => r.model === 'Zils d3-mini').secondary, 32);
  assert.equal(Math.round(sgd.rows.find(r => r.model === 'Opus 5.5').score * 500), 397);
  const lmes = data.find(d => d.name === 'LongMemEval-S · frontier reader');
  assert.equal(lmes.track, 'Supersession');
  assert.equal(lmes.cases, 54);
  assert.equal(Math.round(lmes.rows[0].score * 54), 51);
  const { supersession } = require('../public/paired-decisions.json');
  assert.equal(supersession.seenCases + supersession.unseenCases, supersession.cases);
  const zils = supersession.rows.find(r => r.name.includes('trained adapter'));
  assert.equal(zils.exactReplace, 85);
  assert.equal(zils.absentFalseReplace, 2);
  assert.equal(zils.unseenFalseReplace, 0);
  assert.equal(supersession.rawChatSgd.cases, 500);
  assert.equal(supersession.rawChatSgd.hybridLatestPositive.hybridCorrect, 461);
  assert.equal(supersession.rawChatLongMemEval.distinctCases, 66);
  assert.equal(supersession.rawChatLongMemEval.hybridLatestPositive.hybridCorrect, 49);
  assert.equal(supersession.frontierBoundary.longMemEvalS.cases, 54);
  assert.equal(supersession.frontierBoundary.stateMemBench.cases, 60);
});
