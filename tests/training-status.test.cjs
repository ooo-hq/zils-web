const { test } = require('node:test');
const assert = require('node:assert/strict');
const { trainingProgress, TRAINING_STAGES, currentTrainingJob } = require('../.private/test-build/training-status.js');
const { STATUSES, jobSchema } = require('../.private/test-build/training.js');
const job = status => ({ id: '123e4567-e89b-42d3-a456-426614174000', name: 'support-routing-v1', status });

test('every backend state has a customer-facing explanation and next step', () => {
  for (const status of STATUSES) {
    const state = trainingProgress(job(status));
    assert.ok(state.label && state.title && state.detail && state.next);
    assert.ok(state.stage === null || (state.stage >= 0 && state.stage <= TRAINING_STAGES.length));
  }
});
test('approval and queue waits never claim the model is already training', () => {
  const approval = trainingProgress(job('awaiting_approval'));
  const queued = trainingProgress(job('queued'));
  assert.equal(approval.tone, 'waiting');
  assert.match(approval.detail, /approve and assign/);
  assert.equal(queued.tone, 'waiting');
  assert.match(queued.title, /Waiting to start/);
  assert.equal(trainingProgress(job('running')).tone, 'active');
});
test('failure does not invent which earlier stages completed', () => {
  const state = trainingProgress(job('failed'));
  assert.equal(state.stage, null);
  assert.equal(state.tone, 'stopped');
});
test('completed, qualified, and non-qualifying results stay distinct', () => {
  const finished = trainingProgress(job('completed'));
  const accepted = trainingProgress({ ...job('completed'), result: { delivery: { status: 'accepted' } } });
  const rejected = trainingProgress({ ...job('completed'), result: { delivery: { status: 'no_qualifying_model' } } });
  assert.doesNotMatch(finished.title, /ready to download/);
  assert.match(accepted.title, /ready to download/);
  assert.match(rejected.title, /No model met/);
  assert.equal(rejected.stage, TRAINING_STAGES.length);
  assert.equal(rejected.tone, 'done');
});

test('a run whose starting model was already perfect says no training is needed, not "try more examples"', () => {
  const finished = (baseline) => trainingProgress({ ...job('completed'), result: { delivery: { status: 'no_qualifying_model' }, baseline, miners: [], weights: {} } });
  // The invoice-or-resume run on 28 Nov 2026: every test PDF right, Brier about 2e-31.
  const perfect = finished({ accuracy: 1, brier: 1.97e-31, skill: 1 });
  assert.match(perfect.title, /already answers this without training/);
  assert.match(perfect.next, /zils-shared/);
  assert.doesNotMatch(perfect.next, /more varied/);
  assert.equal(perfect.label, 'No training needed');
  assert.equal(perfect.tone, 'done');
  // All right but unsure leaves room for training to help, so the usual message stays.
  assert.match(finished({ accuracy: 1, brier: 0.08, skill: 0.6 }).title, /No model met/);
  assert.match(finished({ accuracy: 0.8, brier: 0.002, skill: 0.9 }).title, /No model met/);
});

test('qualification runs parse and read as worker grading, not a customer model', () => {
  const row = { ...job('completed'), result: { delivery: { status: 'qualification_complete' }, baseline: { accuracy: 0.9, brier: 0.1, skill: 0.5 }, miners: [], weights: {} } };
  assert.ok(jobSchema.safeParse(row).success);
  const state = trainingProgress(row);
  assert.match(state.label, /Qualification/);
  assert.doesNotMatch(state.title, /ready to download/);
});
test('a stale result cannot turn a running job into a completed one', () => {
  const state = trainingProgress({ ...job('running'), result: { delivery: { status: 'accepted' } } });
  assert.equal(state.stage, 1);
  assert.equal(state.tone, 'active');
  assert.equal(jobSchema.parse(job('awaiting_approval')).status, 'awaiting_approval');
});

test('the workspace prioritizes unfinished work over a newer completed run', () => {
  const complete = { ...job('completed'), id: 'finished' };
  const active = { ...job('awaiting_approval'), id: 'waiting' };
  assert.equal(currentTrainingJob([complete, active]), active);
  assert.equal(currentTrainingJob([complete]), complete);
  assert.equal(currentTrainingJob([]), undefined);
});

test('capacity waits and activation retries explain the next automatic step', () => {
  const waiting = trainingProgress({ ...job('awaiting_approval'), workflow: { state: 'waiting_capacity' } });
  assert.match(waiting.title, /capacity/i);
  assert.equal(waiting.tone, 'waiting');
  const accepted = { ...job('completed'), result: { delivery: { status: 'accepted' } } };
  const retrying = trainingProgress({ ...accepted, workflow: { state: 'activation_failed' } });
  assert.match(retrying.next, /retry/i);
  assert.doesNotMatch(retrying.title, /ready to use/i);
  const ready = trainingProgress({ ...accepted, workflow: { state: 'ready', model_id: 'customer-model' } });
  assert.match(ready.title, /ready to use/i);
  assert.match(ready.next, /API key/i);
  const stale = trainingProgress({ ...job('running'), workflow: { state: 'ready' } });
  assert.equal(stale.tone, 'active');
});

test('image readiness requires accepted completion and verified activation; stale upgrade needs review', () => {
  const {isImageReady}=require('../.private/test-build/training-status.js');
  const image={...job('completed'),model:{id:'imajev-4b-v1'},result:{delivery:{status:'accepted'}}};
  for(const state of ['activating','activation_failed','needs_review']) assert.equal(isImageReady({...image,workflow:{state,model_id:'must-not-be-shown'}}),false);
  assert.equal(isImageReady({...image,workflow:{state:'ready',model_id:'verified-image'}}),true);
  assert.equal(isImageReady({...image,model:{id:'d3-mini-4.5b-v1',inputs:{images:4,video:true}},image_intake:{version:'zils-image-intake/v1'},workflow:{state:'ready',model_id:'verified-image'}}),true);
  assert.equal(isImageReady({...image,model:{id:'d3-mini-4.5b-v1'},workflow:{state:'ready',model_id:'text-model'}}),false);
  assert.equal(isImageReady({...image,status:'running',workflow:{state:'ready',model_id:'verified-image'}}),false);
  const stale=trainingProgress({...image,workflow:{state:'needs_review'}});
  assert.match(stale.label,/Needs review/);
  assert.doesNotMatch(stale.title,/ready/i);
});

test('a run waiting for a worker shows the service\'s reason when it sends one', () => {
  const waiting = workflow => trainingProgress({ ...job('awaiting_approval'), workflow });
  const reason = 'Waiting for a qualified, available training worker: no training worker\'s qualification is current.';
  assert.equal(waiting({ state: 'waiting_worker', message: reason }).detail, reason);
  assert.match(waiting({ state: 'waiting_worker' }).detail, /approved worker will pick up/);
  assert.match(waiting({ state: 'waiting_worker', message: 'x'.repeat(400) }).detail, /approved worker will pick up/);
});
