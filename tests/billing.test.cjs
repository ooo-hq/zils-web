const test = require('node:test');
const assert = require('node:assert/strict');
const { billingApi, BillingError, formatCredit, formatBalance, checkoutIntent, pendingCheckout, attachCheckout, settleCheckout } = require('../.private/test-build/billing.js');

const id = '8d36a658-4773-435f-bc96-3b42901baa9e';
const purchase = '91f22b36-83bd-5da1-90f8-a4b5dc8a6e52';
const summary = {
  mode: 'test', currency: 'usd', balance_nanos: '5000000000', reserved_nanos: '2000000000', available_nanos: '3000000000',
  free_training_runs: 1, topup_amounts_cents: [500, 2000, 5000, 10000],
  transactions: [{ id: 'ledger-1', kind: 'topup', amount_nanos: '5000000000', created_at: '2026-10-08T12:00:00Z', reference: id }],
  payments: [{ id: purchase, amount_cents: 500, status: 'paid', created_at: '2026-10-08T12:00:00Z', receipt_url: 'https://pay.stripe.com/receipts/payment/test' }],
};
const response = (body, status = 200) => new Response(JSON.stringify(body), { status });
const memory = () => { const items = new Map(); return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) }; };

test('billing uses fresh session tokens, no cache, and the decision API endpoint contract', async () => {
  const calls = [];
  let generation = 0;
  const api = billingApi('https://api.example/decision/', async () => `session-${++generation}`, async (url, options) => {
    calls.push({ url, ...options });
    return response(options.method === 'GET' ? summary : { url: 'https://checkout.stripe.com/c/pay/test', purchase_id: purchase });
  });
  assert.deepEqual(await api.summary(), summary);
  assert.deepEqual(await api.checkout(500, id), { url: 'https://checkout.stripe.com/c/pay/test', purchase_id: purchase });
  assert.deepEqual(calls.map(call => [call.url, call.method, call.headers.Authorization, call.body]), [
    ['https://api.example/decision/v1/billing', 'GET', 'Bearer session-1', undefined],
    ['https://api.example/decision/v1/billing/checkout', 'POST', 'Bearer session-2', JSON.stringify({ amount_cents: 500, idempotency_key: id })],
  ]);
  for (const call of calls) { assert.equal(call.cache, 'no-store'); assert.equal(call.credentials, 'omit'); assert.equal(call.redirect, 'error'); assert.ok(call.signal instanceof AbortSignal); }
});

test('invalid amounts, IDs, and missing sessions cannot start checkout', async () => {
  let sent = 0;
  const request = async () => { sent++; return response({}); };
  const api = billingApi('https://api.example', async () => 'session', request);
  for (const amount of [0, 499, 500.5, 999999, NaN]) await assert.rejects(api.checkout(amount, id));
  await assert.rejects(api.checkout(500, '../purchase'));
  await assert.rejects(billingApi('https://api.example', async () => '', request).summary(), error => error instanceof BillingError && error.status === 401);
  assert.equal(sent, 0);
});

test('checkout redirects only to HTTPS Stripe Checkout without credentials or custom ports', async () => {
  for (const url of ['javascript:alert(1)', 'http://checkout.stripe.com/c/pay/x', 'https://checkout.stripe.com.evil.example/x', 'https://evil.example/checkout.stripe.com', 'https://user@checkout.stripe.com/x', 'https://checkout.stripe.com:444/x', '/relative']) {
    const api = billingApi('https://api.example', async () => 'session', async () => response({ url, purchase_id: purchase }));
    await assert.rejects(api.checkout(500, id), /unexpected response/i);
  }
});

test('malformed or inconsistent balances fail closed and unsafe receipt links are omitted', async () => {
  for (const patch of [{ available_nanos: '4000000000' }, { balance_nanos: 5000000000 }, { balance_nanos: 'not-a-number' }, { reserved_nanos: '1.5' }, { reserved_nanos: '-1' }, { free_training_runs: -1 }, { mode: 'sandbox' }, { topup_amounts_cents: [123] }]) {
    const api = billingApi('https://api.example', async () => 'session', async () => response({ ...summary, ...patch }));
    await assert.rejects(api.summary(), /unexpected response/i);
  }
  const api = billingApi('https://api.example', async () => 'session', async () => response({ ...summary, payments: [{ ...summary.payments[0], receipt_url: 'javascript:alert(1)' }] }));
  assert.equal((await api.summary()).payments[0].receipt_url, null);
});

test('failures use safe messages and uncertain checkout requests are never automatically retried', async () => {
  let attempts = 0;
  const api = billingApi('https://api.example', async () => 'session', async () => { attempts++; throw new Error('private details'); });
  await assert.rejects(api.checkout(500, id), error => error.status === 0 && !error.message.includes('private details'));
  assert.equal(attempts, 1);
  for (const status of [401, 403, 409, 429, 503]) {
    const failed = billingApi('https://api.example', async () => 'session', async () => response({ error: 'private details' }, status));
    await assert.rejects(failed.summary(), error => error instanceof BillingError && error.status === status && !error.message.includes('private details'));
  }
});

test('only a verified checkout_paid conflict exposes a terminal checkout code', async () => {
  for (const [status, code, expected] of [[409, 'checkout_paid', 'checkout_paid'], [503, 'checkout_paid', undefined], [409, 'private-diagnostic-code', undefined]]) {
    const api = billingApi('https://api.example', async () => 'session', async () => response({ error: { code, message: 'private-details' } }, status));
    await assert.rejects(api.checkout(500, id), error => error instanceof BillingError && error.code === expected && !error.message.includes('private-details'));
  }
});

test('legacy API-key authentication at the billing endpoint is a service error, not an expired session', async () => {
  const api = billingApi('https://api.example', async () => 'valid-user-session', async () => response({
    error: { code: 'invalid_credentials', message: 'API key is invalid or revoked.' },
  }, 401));
  await assert.rejects(api.summary(), error => error instanceof BillingError && error.code === 'billing_unavailable' && !/sign in/i.test(error.message));
  const expired = billingApi('https://api.example', async () => 'expired-user-session', async () => response({
    error: { code: 'service_unavailable', message: 'Your session has expired; sign in again.' },
  }, 401));
  await assert.rejects(expired.summary(), error => error.status === 401 && error.code === undefined && /sign in/i.test(error.message));
});

test('credit formatting preserves nano-dollar usage and values beyond safe Number precision', () => {
  assert.equal(formatCredit('5000000000'), '$5.00');
  assert.equal(formatCredit('4999999958'), '$4.999999958');
  assert.equal(formatCredit('-42'), '−$0.000000042');
  assert.equal(formatCredit('10000000000000000042'), '$10,000,000,000.000000042');
});

test('balance and spend display round to cents without hiding sub-cent amounts or debt', () => {
  for (const [value, expected] of [
    ['2000199342', '$2.00'], ['1995000000', '$2.00'], ['2005000000', '$2.01'],
    ['0', '$0.00'], ['199342', '<$0.01'], ['-42', '<$0.01 owed'],
    ['263352720', '$0.26'], ['151146743632', '$151.15'],
    ['-2000199342', '−$2.00'], ['10000000000000000042', '$10,000,000,000.00'],
  ]) assert.equal(formatBalance(value), expected);
});

test('checkout intent persists across reloads and is isolated by account and mode', () => {
  const storage = memory();
  const scope = 'https://api.example:account-one:test';
  const intent = checkoutIntent(storage, scope, 500, () => id);
  assert.deepEqual(intent, { amount_cents: 500, idempotency_key: id });
  assert.deepEqual(checkoutIntent(storage, scope, 500, () => { throw new Error('must reuse'); }), intent);
  assert.deepEqual(pendingCheckout(storage, scope), intent);
  assert.equal(pendingCheckout(storage, 'https://api.example:account-two:test'), null);
  assert.equal(pendingCheckout(storage, 'https://api.example:account-one:live'), null);
  assert.throws(() => checkoutIntent(storage, scope, 2000, () => id), /continue/i);
  settleCheckout(storage, scope, summary.payments);
  assert.deepEqual(pendingCheckout(storage, scope), intent);
  attachCheckout(storage, scope, purchase);
  settleCheckout(storage, scope, [{ ...summary.payments[0], status: 'pending' }]);
  assert.deepEqual(pendingCheckout(storage, scope), { ...intent, purchase_id: purchase });
  settleCheckout(storage, scope, summary.payments);
  assert.equal(pendingCheckout(storage, scope), null);
});

test('blocked browser storage prevents starting an unrepeatable checkout', () => {
  const storage = { getItem: () => null, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
  assert.throws(() => checkoutIntent(storage, 'scope', 500, () => id), /browser storage/i);
});

test('usage totals preserve large counts and tiny charges, reject malformed values, and remain optional', async () => {
  const usage = { since: '2026-09-08T12:00:00Z', until: '2026-10-08T12:00:00Z', calls: '9007199254740993', failed_calls: '0', active_calls: '0', input_tokens: '90071992547409930', unmetered_calls: '0', training_runs: '1', failed_training_runs: '0', active_training_runs: '0', inference_spend_nanos: '42', training_spend_nanos: '0', models: [] };
  const api = value => billingApi('https://api.example', async () => 'session', async () => response({ ...summary, usage: value }));
  assert.deepEqual((await api(usage).summary()).usage, usage);
  assert.equal((await api(undefined).summary()).usage, undefined);
  for (const patch of [{ calls: -1 }, { calls: '-1' }, { input_tokens: '1.2' }, { inference_spend_nanos: '-42' }, { since: 'yesterday' }]) {
    await assert.rejects(api({ ...usage, ...patch }).summary(), /unexpected response/);
  }
});

test('503 distinguishes temporarily unavailable billing summaries from unconfigured checkout', async () => {
  const api = billingApi('https://api.example', async () => 'session', async () => response({ error: 'private' }, 503));
  await assert.rejects(
    api.summary(),
    error => error instanceof BillingError && error.status === 503 && /temporarily unavailable/i.test(error.message) && !/top-ups/i.test(error.message),
  );
  await assert.rejects(
    api.checkout(500, id),
    error => error instanceof BillingError && error.status === 503 && /not configured/i.test(error.message),
  );
});

test('concurrent summary requests share one in-flight fetch without caching settled results or cross-aborting siblings', async () => {
  const seenTokens = [];
  const releases = [];
  let aborted = 0;
  const request = async (_url, options) => {
    seenTokens.push(options.headers.Authorization);
    options.signal.addEventListener('abort', () => { aborted += 1; }, { once: true });
    await new Promise(resolve => { releases.push(resolve); });
    if (options.signal.aborted) throw new Error('aborted');
    return response(summary);
  };
  const first = billingApi('https://api.example', async () => 'session-a', request);
  const second = billingApi('https://api.example', async () => 'session-a', request);
  const otherToken = billingApi('https://api.example', async () => 'session-b', request);

  const ctrlA = new AbortController();
  const ctrlB = new AbortController();
  const pendingA = first.summary(ctrlA.signal);
  const pendingB = second.summary(ctrlB.signal);
  const pendingOther = otherToken.summary();

  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(seenTokens, ['Bearer session-a', 'Bearer session-b']);

  // Aborting one concurrent caller must not abort the shared request for the remaining sibling.
  ctrlA.abort();
  await assert.rejects(pendingA, error => error instanceof BillingError && error.status === 0);
  assert.equal(aborted, 0);

  releases.splice(0).forEach(fn => fn());
  assert.deepEqual(await pendingB, summary);
  assert.deepEqual(await pendingOther, summary);
  assert.equal(seenTokens.length, 2);

  // After settling, a subsequent refresh must issue a fresh network request.
  const next = first.summary();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(seenTokens.length, 3);
  releases.splice(0).forEach(fn => fn());
  assert.deepEqual(await next, summary);

  // Aborting the sole remaining caller aborts the underlying fetch.
  const ctrlSolo = new AbortController();
  const solo = first.summary(ctrlSolo.signal);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(seenTokens.length, 4);
  ctrlSolo.abort();
  await assert.rejects(solo, error => error instanceof BillingError && error.status === 0);
  assert.equal(aborted, 1);
  releases.splice(0).forEach(fn => fn());
});

test('starter credit claim parses grant ledger items and maps eligibility error codes', async () => {
  const grantedSummary = {
    mode: 'live',
    currency: 'usd',
    balance_nanos: '2000000000',
    reserved_nanos: '0',
    available_nanos: '2000000000',
    promo_nanos: '2000000000',
    free_training_runs: 0,
    topup_amounts_cents: [500, 2000, 5000, 10000],
    starter_credit: { enabled: true, amount_nanos: '2000000000', claimed: true, eligible: false },
    transactions: [{ id: 'g1', kind: 'grant', amount_nanos: '2000000000', created_at: '2026-12-21T20:00:00Z', reference: 'starter:u1' }],
    payments: [],
  };
  let seen = null;
  const api = billingApi('https://training.zils.ai/decision', async () => 'session-token', async (url, init) => {
    seen = { url, method: init.method, body: init.body };
    return new Response(JSON.stringify({ status: 'granted', amount_nanos: '2000000000', summary: grantedSummary }), { status: 200 });
  });
  const claimed = await api.claimStarterCredit();
  assert.equal(seen.url, 'https://training.zils.ai/decision/v1/billing/starter-credit');
  assert.equal(seen.method, 'POST');
  assert.equal(seen.body, '{}');
  assert.equal(claimed.amount_nanos, '2000000000');
  assert.equal(claimed.summary.transactions[0].kind, 'grant');
  assert.equal(claimed.summary.promo_nanos, '2000000000');

  for (const [status, code, snippet] of [
    [400, 'email_unconfirmed', 'Confirm your account'],
    [403, 'starter_credit_ineligible', 'not eligible'],
    [409, 'starter_credit_claimed', 'already been claimed'],
    [429, 'starter_credit_unavailable', 'limit has been reached'],
  ]) {
    const failApi = billingApi('https://training.zils.ai/decision', async () => 'session-token', async () =>
      new Response(JSON.stringify({ error: { code } }), { status }),
    );
    await assert.rejects(
      () => failApi.claimStarterCredit(),
      error => error instanceof BillingError && error.status === status && error.code === code && error.message.includes(snippet),
    );
  }
});

test('auto-recharge client handles card setup, settings validation, and card removal', async () => {
  const autoSummary = {
    mode: 'live',
    currency: 'usd',
    balance_nanos: '5000000000',
    reserved_nanos: '0',
    available_nanos: '5000000000',
    free_training_runs: 1,
    topup_amounts_cents: [500, 2000, 5000, 10000],
    auto_recharge: {
      enabled: true,
      threshold_cents: 500,
      amount_cents: 2000,
      monthly_cap_cents: 10000,
      monthly_spent_cents: 2000,
      paused: false,
      last_error: null,
      payment_method: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2029 },
    },
    transactions: [],
    payments: [{ id: '91f22b36-83bd-5da1-90f8-a4b5dc8a6e52', amount_cents: 2000, status: 'paid', source: 'auto_recharge', created_at: '2026-12-21T20:00:00Z', receipt_url: null }],
  };
  const seen = [];
  const api = billingApi('https://training.zils.ai/decision', async () => 'session-token', async (url, init) => {
    seen.push({ url, method: init.method, body: init.body });
    if (url.endsWith('/payment-method/setup')) {
      return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/setup/cs_test_1' }), { status: 200 });
    }
    return new Response(JSON.stringify(autoSummary), { status: 200 });
  });

  const setup = await api.setupPaymentMethod();
  assert.equal(setup.url, 'https://checkout.stripe.com/c/setup/cs_test_1');

  // Client rejects cap < amount before sending request.
  await assert.rejects(
    () => api.saveAutoRecharge({ enabled: true, threshold_cents: 500, amount_cents: 5000, monthly_cap_cents: 2000 }),
    error => error instanceof BillingError && error.code === 'invalid_auto_recharge',
  );
  assert.equal(seen.length, 1);

  const saved = await api.saveAutoRecharge({ enabled: true, threshold_cents: 500, amount_cents: 2000, monthly_cap_cents: 10000 });
  assert.equal(saved.auto_recharge.enabled, true);
  assert.equal(saved.auto_recharge.payment_method.last4, '4242');

  await api.removePaymentMethod();
  assert.deepEqual(
    seen.map(s => s.url.replace('https://training.zils.ai/decision', '')),
    ['/v1/billing/payment-method/setup', '/v1/billing/auto-recharge', '/v1/billing/payment-method/remove'],
  );
});
