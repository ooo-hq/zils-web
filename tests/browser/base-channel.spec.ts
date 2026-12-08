import { test, expect, type Page } from '@playwright/test';

// The live discovery shape (7 Dec 2026): stable and a weekly latest profile, no pools catalog.
const stable = { id: 'd3-mini-4.5b-v1', name: 'd3-mini 4.5B', base: 'zils-ai/d3-mini-4.5b-v1', base_revision: 'b54402a963373cc44713f18c9596c580e31cc68b', max_input_tokens: 8192, inputs: { images: 4, video: true } };
const weekly = { id: 'd3-mini-4.5b-2026w49', name: 'z3-mini weekly soup 2026-w49', base: 'zils-ai/z3-mini-weekly', base_revision: '018bc1c8c93c4ce56070b927ce13a264f4077c55', max_input_tokens: 8192, inputs: { images: 4, video: true }, parent: { id: stable.id, base_revision: stable.base_revision } };
const jobId = '10000000-0000-4000-8000-000000000001';

// Every service request is intercepted; nothing reaches a real coordinator.
async function prepared(page: Page, config: object) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const created: Record<string, unknown> = {};
  const user = { id: '10000000-0000-4000-8000-000000000002', email: 'client@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: user.id, exp: expires })).toString('base64url')}.browser-test`;
  await page.addInitScript(({ user, token, expires }) => {
    localStorage.setItem('zils-training-auth', JSON.stringify({ user, access_token: token, refresh_token: 'browser-test', token_type: 'bearer', expires_in: 3600, expires_at: expires }));
  }, { user, token, expires });
  let job: { id: string; name: string; status: string; model?: object } | undefined;
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === 'http://127.0.0.1:3107') return route.continue();
    if (!['http://127.0.0.1:8998', 'http://127.0.0.1:8999'].includes(url.origin)) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/v1/config') return route.fulfill({ headers, json: config });
    if (url.pathname.startsWith('/auth/v1/')) return route.fulfill({ json: user, headers });
    if (request.method() === 'PUT' && url.pathname.startsWith('/storage/v1/object/')) return route.fulfill({ json: {}, headers });
    if (url.pathname === '/v1/jobs' && request.method() === 'GET') return route.fulfill({ json: { jobs: job ? [job] : [] }, headers });
    if (url.pathname === '/v1/jobs' && request.method() === 'POST') {
      Object.assign(created, request.postDataJSON());
      const body = request.postDataJSON();
      job = { id: jobId, name: body.name, status: 'uploading', model: body.model === weekly.id ? { id: weekly.id, name: weekly.name, base: weekly.base, base_revision: weekly.base_revision } : { id: stable.id, name: stable.name, base: stable.base, base_revision: stable.base_revision } };
      const slots = Object.fromEntries(['train', 'calibration', 'test'].map(split => [split, { url: `http://127.0.0.1:8998/storage/v1/object/upload/sign/fez-training-data/${jobId}/inputs/${split}.jsonl?token=test-upload`, method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' } }]));
      return route.fulfill({ json: { job, uploads: slots }, headers });
    }
    if (url.pathname === `/v1/jobs/${jobId}/submit` && job) { job.status = 'validating'; return route.fulfill({ json: { job }, headers }); }
    return route.fulfill({ status: 404, json: { error: 'Unexpected test request' }, headers });
  });
  await page.goto('/train?by=examples');
  await page.getByRole('button', { name: 'I have training data', exact: true }).click();
  await page.getByRole('link', { name: 'Import labeled examples', exact: true }).click();
  await page.getByRole('button', { name: 'Text examples', exact: true }).click();
  await page.getByLabel('The decision', { exact: true }).fill('Which team should handle this support ticket?');
  await page.getByRole('button', { name: 'Use prepared files', exact: true }).click();
  return created;
}

const row = (id: string, label: string) => JSON.stringify({ id, group_id: id, family: 'support-routing', state: { text: `ticket ${id}` }, question: { type: 'choice', instructions: 'Choose the responsible team.', criteria: { billing: 'Invoices', technical: 'Software' } }, label });
const file = (split: string, n: number) => ({ name: `${split}.jsonl`, mimeType: 'application/x-ndjson', buffer: Buffer.from(Array.from({ length: n }, (_, i) => row(`${split}-${i}`, i % 2 ? 'billing' : 'technical')).join('\n') + '\n') });

test('the base model is one closed line that opens to compare, and latest pins the weekly profile', async ({ page }) => {
  const created = await prepared(page, { model: stable, channels: { stable, latest: weekly } });
  const line = page.getByText('Base model: z3-mini 4.5B (stable, recommended)', { exact: true });
  await expect(line).toBeVisible();
  const choice = page.getByRole('group', { name: 'Base model' });
  await expect(choice).toBeHidden();
  await line.scrollIntoViewIfNeeded();
  const block = page.locator('details', { has: page.locator('summary', { hasText: /^Base model:/ }) });
  await block.screenshot({ path: '.private/base-channel/dark-closed.png' });
  await line.click();
  await expect(choice.getByRole('radio', { name: /Stable/ })).toBeChecked();
  await expect(choice.getByText('z3-mini weekly soup 2026-w49')).toBeVisible();
  await expect(choice.getByRole('link', { name: 'zils-ai/z3-mini-weekly at 018bc1c' })).toHaveAttribute('href', `https://huggingface.co/zils-ai/z3-mini-weekly/tree/${weekly.base_revision}`);
  await choice.getByRole('radio', { name: /Latest/ }).check();
  await expect(page.getByText('Base model: z3-mini weekly soup 2026-w49 (latest)', { exact: true })).toBeVisible();
  await block.screenshot({ path: '.private/base-channel/dark-latest.png' });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await block.screenshot({ path: '.private/base-channel/light-latest.png' });
  await page.setViewportSize({ width: 390, height: 900 });
  await block.screenshot({ path: '.private/base-channel/mobile-latest.png' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByLabel('Run name', { exact: true }).fill('latest-picker');
  for (const [split, n] of [['train', 12], ['calibration', 6], ['test', 6]] as const) await page.locator(`#dataset-${split}`).setInputFiles(file(split, n));
  await page.getByRole('radio', { name: /^Open tier · free/ }).check();
  await page.getByLabel('I am authorized', { exact: false }).check();
  await page.getByRole('button', { name: 'Send for training', exact: true }).click();
  await expect.poll(() => created.name).toBe('latest-picker');
  expect(created).toMatchObject({ base_channel: 'latest', model: weekly.id });
});

test('stable sends the default request, and one model under both channels shows no choice', async ({ page }) => {
  await prepared(page, { model: stable, channels: { stable, latest: stable } });
  await expect(page.getByRole('group', { name: 'Base model' })).toHaveCount(0);
});
