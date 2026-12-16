import { expect, test } from '@playwright/test';
import showcase from '../../data/shorting-showcase.json';

test('Rescore live refreshes the selected row and leaves its last verified result on failure', async ({ page }) => {
  const row = showcase.live_subnets.find(r => r.netuid === 127)!;
  await page.route('**/api/shorting/history', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/shorting/mainnet', route => route.fulfill({ status: 503, json: { error: 'Offline' } }));
  let calls = 0;
  await page.route('**/api/shorting/score', route => {
    expect(route.request().postDataJSON()).toEqual({ netuid: 127, force: true });
    if (calls++) return route.fulfill({ status: 502, json: { error: 'Missing history.' } });
    return route.fulfill({ json: {
      ...row, block_now: 10_000_000, scored_at: '2026-12-15T20:00:00Z', cached: false,
      features: { ...row.features, tao_in: 3333, vol_to_pool_ratio: 0.32 },
      custom: { ...row.custom, p_squeeze10: 0.345 },
      market: { netuid: 127, exists: true, cap_room_tao: 15 },
    } });
  });
  await page.route('**/api/shorting/markets', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/shorting/mainnet?*', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/shorting');
  await page.getByRole('tab', { name: /Mainnet/ }).click();
  const rescore = page.getByRole('button', { name: 'Rescore live' });
  await expect(page.getByText(/snapshot block 9,695,580/)).toBeVisible();
  await rescore.click();
  await expect(page.getByText(/finalized block 10,000,000/)).toBeVisible();
  await expect(page.getByText('34.5%', { exact: true }).first()).toBeVisible();
  await page.getByRole('tab', { name: 'On-chain inputs' }).click();
  await expect(page.getByText('3,333 TAO (0.32×)')).toBeVisible();
  await rescore.click();
  await expect(page.getByText(/Missing history. Previous score still shown/)).toBeVisible();
  await expect(page.getByText(/finalized block 10,000,000/)).toBeVisible();
  await page.getByRole('tab', { name: /Held-out backtest/ }).click();
  await expect(page.getByText(/finalized block 10,000,000/)).toHaveCount(0);
});

test('Daily forecasts replace the snapshot and show pending and settled picks separately', async ({ page }) => {
  const row = showcase.live_subnets.find(r => r.netuid === 127)!;
  await page.route('**/api/shorting/mainnet', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/shorting/history', route => route.fulfill({ json: {
    latest: { date: '2026-12-16', block: 10000000, rows: [
      { ...row, block_now: 10000000, challenger: { model: 'test-model', probability: 0.233 } },
    ] },
    rounds: [
      { date: '2026-12-16', count: 1, hasPicks: true, skipped: 0, target: 10050400, scores: null, voids: 0 },
      { date: '2026-12-12', count: 118, skipped: 0, target: 9745980, scores: [{ name: 'stock', hits: 5, evaluated: 19, brier: 0.3333 }], voids: 1 },
    ],
  } }));
  await page.route('**/api/shorting/markets', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/shorting/mainnet?*', route => route.fulfill({ status: 503, json: {} }));
  await page.goto('/shorting');
  await page.getByRole('tab', { name: /Mainnet/ }).click();
  await expect(page.getByText(/Swing model · 23.3%.*V3 · .*V3 Box · /)).toBeVisible();
  await page.getByRole('tab', { name: 'Track record' }).click();
  await expect(page.getByRole('columnheader', { name: 'V3', exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'V3 Box' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Picks' })).toHaveAttribute('href', /2026-12-16\.picks\.json$/);
  await expect(page.getByText('Brier 0.3333')).toBeVisible();
  await expect(page.getByText('10,050,400 · Pending')).toBeVisible();
  await expect(page.getByText('5 / 19', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /Settled/ })).toHaveAttribute('href', /2026-12-12\.settled\.json$/);
});

test('Market replay compares forecasts, filters by room and checks selected capacity automatically', async ({ page }) => {
  const row = showcase.live_subnets.find(r => r.netuid === 127)!;
  const pool = { id: 127, name: 'Zils', registered: 5, price: 0.02, proceeds: 5, room: 0.13, pool: 2000 };
  const other = { ...pool, id: 41, name: 'Other', proceeds: 0, room: 150 };
  await page.route('**/api/shorting/history', route => route.fulfill({ json: {
    latest: { date: '2026-12-16', block: 101, rows: [{ ...row, registered: 5 }] }, rounds: [],
  } }));
  await page.route('**/api/shorting/markets', route => route.fulfill({ json: [
    { time: Date.now()-3600000, block: 100, cap: 1, enabled: true, rows: [{ ...pool, price: 0.01, proceeds: 0 }, other] },
    { time: Date.now(), block: 102, cap: 5, enabled: true, rows: [pool, other] },
  ] }));
  await page.route('**/api/shorting/mainnet', route => route.fulfill({ status: 503, json: {} }));
  let checks = 0;
  await page.route('**/api/shorting/mainnet?*', route => {
    expect(route.request().url()).toContain('netuid=127');
    if (checks++) return route.fulfill({ status: 503, json: { error: 'Offline' } });
    return route.fulfill({ json: { exists: true, netuid: 127, cap_room_tao: 0.13, pool_tao: 2000, short_proceeds_total_tao: 5, base_rate_pct: 30, latency_ms: 3 } });
  });
  await page.goto('/shorting');
  await expect(page.getByText(/1 of 2 markets/)).toBeVisible();
  await page.getByRole('button', { name: 'Both (1)' }).click();
  await expect(page.getByLabel('Filter markets')).toHaveValue('both');
  await page.getByLabel('Filter markets').selectOption('gap');
  await expect(page.getByText('SN41 Other')).toHaveCount(0);
  await page.getByRole('button', { name: 'SN127 Zils', exact: true }).click();
  await expect(page.getByRole('img', { name: /Short proceeds and price/ })).toBeVisible();
  await page.getByLabel('Snapshot time').selectOption('0');
  await expect(page.getByText(/Later forecasts are excluded/)).toBeVisible();
  await page.getByLabel('Snapshot time').selectOption('1');
  await page.getByRole('button', { name: 'Open SN127 simulator' }).click();
  await expect(page.getByText(/Exceeds available room of 0.1300 TAO/)).toBeVisible();
  await page.getByRole('button', { name: 'Refresh SN127 market' }).click();
  await expect(page.getByText('Capacity unverified. Simulation only.')).toBeVisible();
  await expect(page.getByText(/Exceeds available room/)).toHaveCount(0);
});
