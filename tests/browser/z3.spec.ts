import { expect, test } from '@playwright/test';

test('z3 launch distinguishes the founding baseline from planned releases and renders the showcase', async ({ page }) => {
  await page.goto('/z3');
  await expect(page).toHaveTitle('z3 — The Zils decision-model line');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('z3');
  const showcase = page.getByRole('region', { name: 'z3 flagship model explorer' });
  await expect(showcase).toBeVisible();
  for (const tier of ['z3-lite', 'z3-mini', 'z3-flash', 'z3']) {
    await expect(showcase.getByRole('tab', { name: new RegExp(tier) }).first()).toBeVisible();
  }
  await expect(page.getByText('not trained by Zils or elected as a miner winner', { exact: false })).toBeVisible();
  await expect(page.locator('a[href*="z3-mini-v1/tree/c9b7515250c0444192767fc00975402f12421413"]').first()).toBeVisible();

  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('z3 connects cleanly to miners, soup, and research', async ({ page }) => {
  await page.goto('/z3');
  await expect(page.locator('a[href="/miners"]').first()).toBeVisible();
  await expect(page.locator('a[href="/soup"]').first()).toBeVisible();
  await page.locator('footer').getByRole('link', { name: 'Research', exact: true }).click();
  await expect(page).toHaveURL('/model');
});
