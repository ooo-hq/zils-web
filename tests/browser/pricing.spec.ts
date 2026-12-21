import { test, expect } from '@playwright/test';

test('pricing shows current rates, live prepaid top-ups, and interactive workflow calculator', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('$0.04', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('$0.20', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('$5', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('$299', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Top-ups are not available yet.')).toHaveCount(0);

  const calc = page.getByLabel('Illustrative workflow cost estimator');
  await expect(calc).toBeVisible();
  const before = await calc.textContent();
  await calc.locator('select').selectOption('sonnet');
  await expect.poll(() => calc.textContent()).not.toBe(before);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 800 } });
  test('no horizontal overflow at 375px', async ({ page }) => {
    await page.goto('/pricing');
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    const slider = page.getByLabel('Illustrative workflow cost estimator').locator('input[type="range"]').first();
    await slider.focus();
    await page.keyboard.press('End');
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
});
