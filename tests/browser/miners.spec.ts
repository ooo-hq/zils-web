import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';

const PORT = Number(process.env.ZILS_MINERS_TEST_PORT ?? 8999);
let mode: 'ok' | 'fail' = 'ok';
let server: Server;

const chainBody = (pool: string, c: string, repo: string) => ({ pool, sha256: c.repeat(64), revision: 'f'.repeat(40), repo, block: 1000000 });
const CHAIN = () => ({
  network: 'test', netuid: 579, block: 8351998, as_of: new Date().toISOString(),
  miners: [
    { uid: 1, hotkey: '5MinerHotkeyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', body: chainBody('d3-mini', 'b', 'miner/body-one'), serving: true },
    { uid: 5, hotkey: '5OutsideHotkeyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', body: chainBody('d3-mini', '9', 'miner/body-two'), serving: false },
    { uid: 7, hotkey: '5LiteHotkeyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', body: chainBody('d3-lite', '8', 'miner/lite-body'), serving: false },
  ],
});
let snapshot = CHAIN();

const sha = (c: string) => c.repeat(64);
const cats = (v: number) => ({ reasoning: v, language: v, retrieval: v, tools: v, arts: v });
const soupRound = (id: string, score: number, members: object[], finished: string) => ({
  round_id: id, pool_id: 'd3-mini', seed: 'ab'.repeat(32), finished_at: finished, members, crown: null,
  category_scores: { ...cats(score), arts: score - 2 }, soup_sha256: sha('c'), subset_sha256: sha('d'), predictions_sha256: sha('e'),
  decision: { rounds: ['d3-mini-2026-11-03', 'd3-mini-2026-11-04', id], items: 9000 },
});
const SOUP = () => ({
  as_of: new Date().toISOString(),
  tiers: [{ pool: 'd3-lite', tier: 'z3-lite', serving: null, bodies: {}, rounds: [] }, {
    pool: 'd3-mini', tier: 'z3-mini', serving: { release: 'z3-mini v1', served_by: 'zils' },
    bodies: { [sha('a')]: { house: 'pplx-decider-flash-v1.2', repo: 'perplexity-ai/pplx-decider-flash-v1.2' }, [sha('b')]: { house: null, repo: 'miner/body-one' } },
    rounds: [
      soupRound('2026-11-05', 71.6, [
        { hotkey: '5House', body_sha256: sha('a'), rate: 0, seat_weight: 0, contribution: 2.5 },
        { hotkey: '5MinerHotkey', body_sha256: sha('b'), rate: 1, seat_weight: 0.8, contribution: 1 },
        { hotkey: '5Unknown', body_sha256: sha('f'), rate: 1, seat_weight: 0, contribution: 0 },
      ], '2026-11-05T03:40:00Z'),
      soupRound('2026-11-04', 71, [{ hotkey: '5House', body_sha256: sha('a'), rate: 0, seat_weight: 0, contribution: 3 }], '2026-11-04T03:41:00Z'),
      soupRound('2026-11-03', 70.2, [{ hotkey: '5House', body_sha256: sha('a'), rate: 0, seat_weight: 0, contribution: 3 }], '2026-11-03T03:39:00Z'),
    ],
  }],
});
let soupMode: 'ok' | 'none' = 'none';

test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/v1/network/soup') {
      if (soupMode === 'none') { res.statusCode = 404; return res.end(); }
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify(SOUP()));
    }
    if (!req.url?.startsWith('/v1/network/bodies')) { res.statusCode = 404; return res.end(); }
    if (mode === 'fail') { res.statusCode = 500; return res.end('{}'); }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(snapshot));
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(PORT, '127.0.0.1', resolve); });
});
test.beforeEach(() => { mode = 'ok'; soupMode = 'ok'; snapshot = CHAIN(); });
test.afterAll(() => new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); }));

test('/bittensor redirects permanently to /miners', async ({ request }) => {
  const res = await request.get('/bittensor', { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(new URL(res.headers().location, 'http://x').pathname).toBe('/miners');
});

test('live soup board renders all four tiers, parts, and scores', async ({ page }) => {
  await page.goto('/miners');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const board = page.locator('#tonight');
  await expect(board).toBeVisible();
  for (const tier of ['z3-lite', 'z3-mini', 'z3-flash', 'z3']) {
    await expect(board.getByRole('article', { name: tier, exact: true })).toBeVisible();
  }
  const mini = board.getByRole('article', { name: 'z3-mini' });
  await expect(mini).toContainText('71.4');
  await expect(mini).toContainText('miner/body-one');
  await expect(mini).toContainText('pplx-decider-flash-v1.2');
});

test('without a soup feed every tier falls back honestly without inventing seats', async ({ page }) => {
  soupMode = 'none';
  await page.goto('/miners');
  const board = page.locator('#tonight');
  await expect(board).toContainText('Tonight’s rounds are unavailable right now.');
  await expect(board.getByRole('article', { name: 'z3-mini' })).toContainText('pplx-decider-flash-v1.2');
});

test('miners on chain renders uids, tiers, bodies, and standing', async ({ page }) => {
  await page.goto('/miners');
  const table = page.getByRole('table', { name: 'Miners on chain' });
  await expect(table).toBeVisible();
  await expect(table).toContainText('miner/body-one');
  await expect(table).toContainText('Paid seat');
  await expect(table).toContainText('Not in tonight’s soup');
  await expect(table.getByRole('link', { name: 'miner/body-one' })).toHaveAttribute('href', `https://huggingface.co/miner/body-one/tree/${'f'.repeat(40)}`);
  await expect(page.getByText('8,351,998').first()).toBeVisible();
});

test('a chain outage reports unavailability and recovers on refresh', async ({ page }) => {
  await page.clock.install();
  mode = 'fail';
  const errors: Error[] = [];
  page.on('pageerror', e => errors.push(e));
  await page.goto('/miners');
  await expect(page.getByText('The chain view is unavailable right now.')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Miners on chain' })).toHaveCount(0);
  mode = 'ok';
  await page.clock.fastForward(30_000);
  await expect(page.getByRole('table', { name: 'Miners on chain' })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const width of [1280, 390, 320]) {
  test(`no horizontal scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/miners');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
