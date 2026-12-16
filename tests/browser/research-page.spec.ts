import { test, expect } from '@playwright/test';

test('/model lists recorded studies, d3-mini sealed evidence, and merging literature with limits', async ({ page }) => {
  await page.goto('/model');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('a[href="/model/b300-study"]').first()).toBeVisible();
  await expect(page.locator('a[href="/model/chess-study"]').first()).toBeVisible();
  await expect(page.locator('main')).toContainText('0.1794');
  await expect(page.locator('main')).toContainText('0.1790');
  await expect(page.locator('a[href="https://arxiv.org/abs/2203.05482"]')).toBeVisible();
  await expect(page.locator('a[href="https://cohere.com/research/papers/command-a-technical-report.pdf"]')).toBeVisible();
  await expect(page.locator('a[href="/soup"]').first()).toBeVisible();
});

test('/model fits desktop and mobile without horizontal overflow', async ({ page }) => {
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/model');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
