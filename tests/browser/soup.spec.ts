import { expect, test } from '@playwright/test';

test('/soup explains greedy soup steps, entry rules, and fits desktop and mobile', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', e => errors.push(e));
  await page.goto('/soup');
  await expect(page).toHaveTitle('Greedy Soup — How z3 is made');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Greedy soup');
  await expect(page.locator('main')).toContainText('0.5 points');
  await expect(page.locator('main')).toContainText('Qwen3.5-4B');
  await expect(page.getByRole('link', { name: /Read soup operations guide/ })).toHaveAttribute('href', 'https://docs.zils.ai/operations/soup');
  await expect(page.getByRole('link', { name: 'Try merging locally' })).toHaveAttribute('href', '/merge');

  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('soup and miners pages use zils-miner, not legacy CLI commit commands', async ({ page }) => {
  for (const path of ['/soup', '/miners']) {
    await page.goto(path);
    const codes = await page.locator('main code').allInnerTexts();
    for (const old of ['zils setup', 'zils doctor', 'zils commit-body', 'zils commit-candidate']) {
      expect(codes, `${path}: ${old}`).not.toContain(old);
    }
  }
});

test('/z3 and /miners link to /soup', async ({ page }) => {
  await page.goto('/z3');
  await expect(page.locator('a[href="/soup"]').first()).toBeVisible();
  await page.goto('/miners');
  await expect(page.locator('a[href="/soup"]').first()).toBeVisible();
});
