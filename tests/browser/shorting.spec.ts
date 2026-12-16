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
  await page.goto('/shorting');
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
  await page.goto('/shorting');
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
