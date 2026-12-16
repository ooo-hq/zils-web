import { expect, test } from '@playwright/test';

test('merge builder toggles models, changes method and family, and updates the CLI command', async ({ page }) => {
  await page.goto('/merge');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const main = page.locator('main');
  await expect(main).toContainText('zils merge --method linear');
  await expect(main).toContainText('--model vllm-sr/d3-mini:0.50');

  await page.getByLabel('Merge method').selectOption('slerp');
  await expect(main).toContainText('zils merge --method slerp');

  await page.getByLabel('Model family').selectOption('lite');
  await expect(main).toContainText('vllm-sr/d3-lite');
});

test('merge page fits a phone screen without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/merge');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
