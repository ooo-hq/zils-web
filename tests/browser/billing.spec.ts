import { test, expect, type Page } from '@playwright/test';

const purchase = '91f22b36-83bd-5da1-90f8-a4b5dc8a6e52';
const usage = {
  since: '2026-09-08T12:00:00Z', until: '2026-10-08T12:00:00Z',
  calls: '1200', failed_calls: '3', active_calls: '2', input_tokens: '1000000', unmetered_calls: '10',
  training_runs: '3', failed_training_runs: '1', active_training_runs: '1',
  inference_spend_nanos: '42000000', training_spend_nanos: '4000000000',
  models: [
    { model_id: 'support-v1', model_name: 'support-routing', calls: '1100', failed_calls: '3', active_calls: '2', input_tokens: '900000', spend_nanos: '37800000' },
    { model_id: null, model_name: null, calls: '100', failed_calls: '0', active_calls: '0', input_tokens: '100000', spend_nanos: '4200000' },
  ],
};
const summary = {
  mode: 'test', currency: 'usd', balance_nanos: '1500000000', reserved_nanos: '500000000', available_nanos: '1000000000',
  free_training_runs: 1, topup_amounts_cents: [500, 2000, 5000, 10000],
  transactions: [{ id: 'ledger-1', kind: 'inference', amount_nanos: '-42', created_at: '2026-10-08T12:00:00Z', reference: 'request-1' }],
  payments: [{ id: purchase, amount_cents: 500, status: 'paid', created_at: '2026-10-08T12:00:00Z', receipt_url: 'https://pay.stripe.com/receipts/payment/test' }],
  usage,
};

async function billing(page: Page, options: { signedIn?: boolean; mode?: string; billingAuth?: 'legacy' | 'expired'; checkout?: 'fail' | 'unsafe' | 'expired' | 'paid' | 'conflict' | 'success'; training402?: boolean; usageMissing?: boolean; usageEmpty?: boolean; availableNanos?: string; starterEligible?: boolean; autoRechargeCard?: boolean } = {}) {
  const user = { id: '10000000-0000-4000-8000-000000000002', email: 'client@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: user.id, exp: expires })).toString('base64url')}.browser-test`;
  if (options.signedIn !== false) await page.addInitScript(({ user, token, expires }) => {
    localStorage.setItem('zils-training-auth', JSON.stringify({ user, access_token: token, refresh_token: 'browser-test', token_type: 'bearer', expires_in: 3600, expires_at: expires }));
  }, { user, token, expires });
  const checkouts: { amount_cents: number; idempotency_key: string }[] = [];
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://checkout.stripe.com') return route.fulfill({ contentType: 'text/html', body: '<h1>Stripe checkout fixture</h1>' });
    if (url.origin === 'http://127.0.0.1:3107') return route.continue();
    if (!['http://127.0.0.1:8998', 'http://127.0.0.1:8999'].includes(url.origin)) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    requests.push(url.pathname);
    if (url.pathname.startsWith('/auth/v1/')) return route.fulfill({ json: user, headers });
    if (url.pathname === '/v1/jobs') return route.fulfill({ json: { jobs: options.training402 ? [{ id: purchase, name: 'Saved training run', status: 'uploading' }] : [] }, headers });
    if (url.pathname === '/v1/account/tier') return route.fulfill({ json: { tier: 'paid', free: { open: true, requests_per_minute: 30, tokens_per_day: 100000, terms_version: '2026-10-28' }, consent: null }, headers });
    if (url.pathname === `/v1/jobs/${purchase}/submit`) return route.fulfill({ status: 402, json: { error: 'Add credit before submitting this job.' }, headers });
    if (url.pathname === '/v1/billing') {
      if (options.billingAuth) return route.fulfill({ status: 401, json: { error: {
        code: options.billingAuth === 'legacy' ? 'invalid_credentials' : 'service_unavailable',
        message: options.billingAuth === 'legacy' ? 'API key is invalid or revoked.' : 'Your session has expired; sign in again.',
      } }, headers });
      return route.fulfill({ json: { ...summary, ...(options.availableNanos !== undefined ? { available_nanos: options.availableNanos, balance_nanos: (BigInt(options.availableNanos) + BigInt(summary.reserved_nanos)).toString() } : {}), ...(options.starterEligible ? { balance_nanos: '0', reserved_nanos: '0', available_nanos: '0', promo_nanos: '0', free_training_runs: 0, starter_credit: { enabled: true, amount_nanos: '2000000000', claimed: false, eligible: true }, transactions: [], payments: [] } : {}), ...(options.autoRechargeCard ? { auto_recharge: { enabled: false, threshold_cents: 500, amount_cents: 2000, monthly_cap_cents: 10000, monthly_spent_cents: 0, paused: false, last_error: null, payment_method: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2029 } } } : {}), mode: options.mode || 'test', usage: options.usageMissing ? undefined : options.usageEmpty ? { ...usage, calls: '0', failed_calls: '0', active_calls: '0', input_tokens: '0', unmetered_calls: '0', training_runs: '0', failed_training_runs: '0', active_training_runs: '0', inference_spend_nanos: '0', training_spend_nanos: '0', models: [] } : usage }, headers });
    }
    if (url.pathname === '/v1/billing/auto-recharge') {
      const body = route.request().postDataJSON();
      return route.fulfill({ json: { ...summary, mode: options.mode || 'test', auto_recharge: { ...body, monthly_spent_cents: 0, paused: false, last_error: null, payment_method: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2029 } }, usage }, headers });
    }
    if (url.pathname === '/v1/billing/starter-credit') {
      const grantedSummary = {
        ...summary,
        mode: options.mode || 'test',
        balance_nanos: '2000000000',
        reserved_nanos: '0',
        available_nanos: '2000000000',
        promo_nanos: '2000000000',
        free_training_runs: 0,
        starter_credit: { enabled: true, amount_nanos: '2000000000', claimed: true, eligible: false },
        transactions: [{ id: 'grant-1', kind: 'grant', amount_nanos: '2000000000', created_at: '2026-12-21T20:00:00Z', reference: 'starter:u1' }],
        payments: [],
        usage,
      };
      return route.fulfill({ json: { status: 'granted', amount_nanos: '2000000000', summary: grantedSummary }, headers });
    }
    if (url.pathname === '/v1/billing/checkout') {
      checkouts.push(route.request().postDataJSON());
      if (options.checkout === 'success') return route.fulfill({ json: { url: 'https://checkout.stripe.com/c/pay/cs_live_fixture', purchase_id: purchase }, headers });
      if (options.checkout === 'expired') return route.fulfill({ status: 410, json: {}, headers });
      if (options.checkout === 'paid' || options.checkout === 'conflict') return route.fulfill({ status: 409, json: { error: { code: options.checkout === 'paid' ? 'checkout_paid' : 'idempotency_conflict' } }, headers });
      if (options.checkout === 'unsafe') return route.fulfill({ json: { url: 'https://evil.example/checkout', purchase_id: purchase }, headers });
      return route.fulfill({ status: 503, json: { error: 'private-provider-details' }, headers });
    }
    return route.fulfill({ status: 404, json: {}, headers });
  });
  return { checkouts, requests, errors };
}

test.describe('isolated test checkout', () => {
  test.skip(process.env.ZILS_BROWSER_BILLING_PREVIEW === 'off');
test('signed-out billing offers existing sign-in and never requests private balances', async ({ page }) => {
  const { requests } = await billing(page, { signedIn: false });
  await page.goto('/billing');
  await expect(page.getByRole('heading', { name: 'Sign in to view billing' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toHaveCount(0);
  expect(requests).not.toContain('/v1/billing');
});

test('account usage is independent of transaction history and models keep unknown history visible', async ({ page }) => {
  const { errors } = await billing(page);
  await page.goto('/usage');
  await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toHaveCount(0);
  const report = page.getByRole('region', { name: 'Account usage', exact: true });
  await expect(report.getByText('1,200', { exact: true })).toBeVisible();
  await expect(report.getByText('1,000,000', { exact: true })).toBeVisible();
  await expect(report.getByText('$4.04', { exact: true })).toBeVisible();
  await expect(report.getByText('Token counts unavailable for 10 earlier calls')).toBeVisible();
  const modelReport = page.getByRole('region', { name: 'API usage by model', exact: true });
  const row = modelReport.getByRole('row').filter({ hasText: 'support-routing' });
  await expect(row).toContainText('1,100');
  await expect(row).toContainText('$0.04');
  await expect(modelReport.getByRole('rowheader', { name: /Model not recorded/ })).toBeVisible();
  await modelReport.getByText('About this report', { exact: true }).click();
  await expect(modelReport.getByText(/One batch item counts as one API call/)).toBeVisible();
  await page.screenshot({ path: '.private/usage-report-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await report.screenshot({ path: '.private/usage-report-mobile.png' });
  await page.goto('/train');
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Usage', exact: true }).click();
  await expect(page).toHaveURL(/\/usage$/);
  expect(errors).toEqual([]);
});

test('missing usage does not invent zero totals or hide billing', async ({ page }) => {
  await billing(page, { usageMissing: true });
  await page.goto('/usage');
  await expect(page.getByText(/Usage reporting is not available yet/)).toBeVisible();
  await expect(page.getByText('Completed API calls', { exact: true })).toHaveCount(0);
  await page.goto('/billing');
  await expect(page.getByText('Available credit', { exact: true })).toBeVisible();
});

test('empty usage reports actual zero totals and explains how models appear', async ({ page }) => {
  await billing(page, { usageEmpty: true });
  await page.goto('/usage');
  await expect(page.getByText(/No recorded API usage in this period/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Account usage', exact: true }).getByRole('definition').filter({ hasText: /^0$/ })).toHaveCount(3);
});

test('unavailable billing keeps the valid workspace session and never asks for another sign-in', async ({ page }) => {
  const { requests } = await billing(page, { billingAuth: 'legacy' });
  await page.goto('/billing');
  await expect(page.locator('main').getByRole('alert')).toHaveText('Billing is not connected on this site yet. Please try again later.');
  await expect(page.getByRole('link', { name: 'Sign in again', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Workspace navigation' }).getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Quickstart', exact: true })).toBeVisible();
  expect(requests).not.toContain('/auth/v1/logout');
});

test('an expired billing session still offers a sign-in link', async ({ page }) => {
  await billing(page, { billingAuth: 'expired' });
  await page.goto('/billing');
  await expect(page.locator('main').getByRole('alert')).toContainText('Your session has expired.');
  await expect(page.getByRole('link', { name: 'Sign in again', exact: true })).toBeVisible();
});

test('billing shows exact server balances, reservations, allowance, receipts and test-only amounts', async ({ page }) => {
  const { errors } = await billing(page);
  await page.goto('/billing');
  await expect(page.getByRole('heading', { name: 'Test mode', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByText('$1.00', { exact: true })).toBeVisible();
  await expect(page.getByText('$0.50', { exact: true })).toBeVisible();
  await expect(page.getByText('1 standard run available', { exact: true })).toBeVisible();
  await expect(page.getByText('Low credit', { exact: true })).toBeVisible();
  await expect(page.getByText('−$0.000000042', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Receipt' })).toHaveAttribute('href', 'https://pay.stripe.com/receipts/payment/test');
  for (const amount of [5, 20, 50, 100]) await expect(page.getByRole('button', { name: `Add $${amount}`, exact: true })).toBeEnabled();
  await expect(page.getByRole('region', { name: 'Account usage', exact: true })).toHaveCount(0);
  await page.screenshot({ path: '.private/billing-desktop.png', fullPage: true });
  await page.getByRole('button', { name: /Account menu for/ }).click();
  await expect(page.getByRole('group', { name: 'Your account' }).getByRole('link', { name: 'Billing', exact: true })).toHaveAttribute('aria-current', 'page');
  expect(errors).toEqual([]);
});

test('returning from checkout does not invent credit and mobile layout stays within viewport', async ({ page }) => {
  await billing(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/billing?checkout=success');
  await expect(page.getByText(/Credit is added only after payment is confirmed/)).toBeVisible();
  await expect(page.getByRole('main').getByText('$1.00', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: '.private/billing-mobile.png', fullPage: true });
  await page.goto('/billing?checkout=cancelled');
  await expect(page.getByText(/Checkout was cancelled/)).toBeVisible();
  await expect(page.getByRole('main').getByText('$1.00', { exact: true })).toBeVisible();
});

test('uncertain checkout reuses persisted idempotency key after reload and locks other amounts', async ({ page }) => {
  const { checkouts } = await billing(page, { checkout: 'fail' });
  await page.goto('/billing');
  await page.getByRole('button', { name: 'Add $20', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('not configured');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Continue $20 checkout', exact: true }).click();
  await expect.poll(() => checkouts.length).toBe(2);
  expect(checkouts[0]).toEqual(checkouts[1]);
  expect(checkouts[0].idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
});

test('unsafe checkout links do not navigate away and verified expiry unlocks a new amount', async ({ page }) => {
  await billing(page, { checkout: 'unsafe' });
  await page.goto('/billing');
  await page.getByRole('button', { name: 'Add $5', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('unexpected response');
  await expect(page).toHaveURL(/\/billing$/);
  await page.unroute('**/*');
  await billing(page, { checkout: 'expired' });
  await page.getByRole('button', { name: 'Continue $5 checkout', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('expired');
  await expect(page.getByRole('button', { name: 'Add $20', exact: true })).toBeEnabled();
});

test('off or live backend cannot enable checkout through the test preview', async ({ page }) => {
  await billing(page, { mode: 'live' });
  await page.goto('/billing');
  await expect(page.getByText(/Top-ups are unavailable in this environment/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toBeDisabled();
});

test('training preview explains reservation and links an insufficient-credit error to billing', async ({ page }) => {
  await billing(page, { training402: true });
  await page.goto('/train');
  await expect(page.getByText(/Submitting a standard run reserves one included run or \$2 in test credit/)).toBeVisible();
  await page.getByRole('button', { name: 'Retry submission', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('Add credit before submitting this job.');
  await expect(page.locator('main').getByRole('alert').getByRole('link', { name: 'Add credit' })).toHaveAttribute('href', '/billing');
});

test('verified already-paid retry clears uncertain checkout while ordinary conflicts keep it', async ({ page }) => {
  await billing(page, { checkout: 'conflict' });
  await page.goto('/billing');
  await page.getByRole('button', { name: 'Add $5', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('could not be continued');
  await expect(page.getByRole('button', { name: 'Add $20', exact: true })).toBeDisabled();
  await page.unroute('**/*');
  const { requests } = await billing(page, { checkout: 'paid' });
  await page.getByRole('button', { name: 'Continue $5 checkout', exact: true }).click();
  await expect(page.getByText('Payment already confirmed.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add $20', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Continue $5 checkout', exact: true })).toHaveCount(0);
  expect(requests).toContain('/v1/billing');
});

});

test.describe('production checkout', () => {
  test.skip(process.env.ZILS_BROWSER_BILLING_PREVIEW !== 'off');

  test('credit and top-ups share the first screen, and usage has its own page', async ({ page }) => {
    const { checkouts, errors } = await billing(page, { mode: 'live' });
    await page.addInitScript(() => localStorage.setItem('zils-theme', 'light'));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/billing');
    const credit = page.getByRole('region', { name: 'Available credit', exact: true });
    const topUp = page.getByRole('region', { name: 'Add credit', exact: true });
    await expect(credit.getByText('$1.00', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Account usage', exact: true })).toHaveCount(0);
    for (const name of ['Available credit', 'Add credit']) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeInViewport();
    }
    await expect(page.getByRole('button', { name: 'Add $100', exact: true })).toBeInViewport();
    const creditBox = (await credit.boundingBox())!;
    const topUpBox = (await topUp.boundingBox())!;
    expect(topUpBox.x).toBeGreaterThanOrEqual(creditBox.x + creditBox.width - 1);
    await page.screenshot({ path: '.private/billing-redesign-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'Refresh', exact: true }).press('Tab');
    const firstTopupLink = page.getByRole('link', { name: 'View pricing', exact: true });
    await expect(firstTopupLink).toBeFocused();
    await firstTopupLink.press('Tab');
    const add = page.getByRole('button', { name: 'Add $5', exact: true });
    await expect(add).toBeFocused();
    expect(await add.evaluate(el => getComputedStyle(el).outlineStyle)).toBe('solid');
    expect(await add.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)');
    await page.goto('/usage');
    await expect(page.getByRole('region', { name: 'Account usage', exact: true }).getByText('$4.04', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'API usage by model', exact: true })).toBeVisible();
    expect(checkouts).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('sidebar rounds the balance while billing details retain exact credit and charges', async ({ page }) => {
    await billing(page, { mode: 'live', availableNanos: '2000199342' });
    await page.goto('/billing');
    await expect(page.getByRole('link', { name: 'Balance $2.00', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Available credit', exact: true }).getByText('$2.000199342', { exact: true })).toBeVisible();
    await expect(page.getByText('−$0.000000042', { exact: true })).toBeVisible();
  });

  test('mobile prioritizes credit and top-ups, with exact negative balances and safe continuation', async ({ page }) => {
    await billing(page, { mode: 'live', availableNanos: '-42' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/billing');
    const credit = page.getByRole('region', { name: 'Available credit', exact: true });
    await expect(credit.getByText('−$0.000000042', { exact: true })).toBeVisible();
    await expect(credit.getByText('No available credit', { exact: true })).toBeVisible();
    const add = page.getByRole('button', { name: 'Add $5', exact: true });
    await expect(add).toBeInViewport();
    expect(await add.evaluate(el => getComputedStyle(el).transitionDuration)).toBe('0s');
    const creditBox = (await credit.boundingBox())!;
    const topupBox = (await page.getByRole('region', { name: 'Add credit', exact: true }).boundingBox())!;
    expect(topupBox.y).toBeGreaterThanOrEqual(creditBox.y + creditBox.height - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: '.private/billing-redesign-mobile.png', fullPage: true });
    await page.screenshot({ path: '.private/billing-redesign-mobile-first-screen.png' });
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    await add.click();
    await expect(page.getByRole('button', { name: 'Continue $5 checkout', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add $20', exact: true })).toBeDisabled();
    await page.screenshot({ path: '.private/billing-redesign-pending.png', fullPage: true });
  });

  test('live billing opens secure checkout with the selected amount and no test notice', async ({ page }) => {
    const { checkouts } = await billing(page, { mode: 'live', checkout: 'success' });
    await page.goto('/billing');
    await expect(page.getByRole('heading', { name: 'Test mode', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Add $20', exact: true }).click();
    await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/cs_live_fixture');
    expect(checkouts).toHaveLength(1);
    expect(checkouts[0].amount_cents).toBe(2000);
  });

  for (const mode of ['off', 'test']) test(`${mode} backend keeps production checkout disabled`, async ({ page }) => {
    const { checkouts } = await billing(page, { mode });
    await page.goto('/billing');
    await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toBeDisabled();
    expect(checkouts).toEqual([]);
  });

  test('live training credit errors link to billing without the test flag', async ({ page }) => {
    await billing(page, { training402: true, mode: 'live' });
    await page.goto('/train');
    await page.getByRole('button', { name: 'Retry submission', exact: true }).click();
    await expect(page.locator('main').getByRole('alert').getByRole('link', { name: 'Add credit' })).toHaveAttribute('href', '/billing');
  });

  test('eligible unpaid accounts can claim $2 inference-only starter credit without a card', async ({ page }) => {
    const { requests, errors } = await billing(page, { mode: 'live', starterEligible: true });
    await page.goto('/billing');
    const claimBtn = page.getByRole('button', { name: 'Claim $2.00 starter credit', exact: true });
    await expect(claimBtn).toBeVisible();
    await claimBtn.click();
    await expect(claimBtn).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Available credit', exact: true })).toContainText('$2.00');
    await expect(page.getByRole('region', { name: 'Available credit', exact: true })).toContainText('Starter credit (inference only)');
    await expect(page.getByRole('region', { name: 'Credit activity', exact: true })).toContainText('Starter credit');
    expect(requests).toContain('/v1/billing/starter-credit');
    expect(errors).toEqual([]);
  });

  test('accounts with a saved card can configure and enable auto-recharge', async ({ page }) => {
    const { requests, errors } = await billing(page, { mode: 'live', autoRechargeCard: true });
    await page.goto('/billing');
    await expect(page.getByText('Visa •••• 4242', { exact: true })).toBeVisible();
    await page.getByLabel('Enable automatic top-ups when balance runs low').check();
    await page.getByRole('button', { name: 'Save auto-recharge settings', exact: true }).click();
    await expect(page.getByText(/Auto-recharge enabled: add \$20 when credit drops below \$5/)).toBeVisible();
    expect(requests).toContain('/v1/billing/auto-recharge');
    expect(errors).toEqual([]);
  });

  test('a failed refresh disables live checkout until a successful refresh', async ({ page }) => {
    await billing(page, { mode: 'live' });
    await page.goto('/billing');
    await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toBeEnabled();
    await page.route('**/v1/billing', route => route.fulfill({ status: 503, json: {}, headers: { 'access-control-allow-origin': '*' } }));
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toBeDisabled();
    await page.unroute('**/v1/billing');
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Add $5', exact: true })).toBeEnabled();
  });
});
