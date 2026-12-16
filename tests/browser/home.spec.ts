import { test, expect } from '@playwright/test';

test('home renders hero, Fit specimen, live handoff ledger, and implemented primitives', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Custom decision models for your product.');
  await expect(page.getByRole('tab', { name: 'CLI scan' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Coding agent' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Wrap a call' })).toBeVisible();
  await page.getByRole('tab', { name: 'Coding agent' }).click();
  await expect(page.getByRole('tab', { name: 'Coding agent' })).toHaveAttribute('aria-selected', 'true');

  // Implemented API primitives only
  await expect(page.getByText('choice · up to 255 options')).toBeVisible();
  await expect(page.getByText('noul · binary probability')).toBeVisible();
  await expect(page.getByText('score · ordered numeric scale')).toBeVisible();
});

test('live Banking77 handoff ledger switches cutoffs cleanly', async ({ page }) => {
  await page.goto('/');
  const ledger = page.locator('#ledger');
  await expect(ledger).toContainText('253/255');
  await expect(ledger).toContainText('0.38s');
  await expect(ledger).toContainText('1.37s');
  const buttons = ledger.getByRole('button');
  expect(await buttons.count()).toBeGreaterThanOrEqual(3);
  await buttons.nth(1).click();
  await expect(ledger).toContainText('0.96');
});

test('data-handling section links to /privacy', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('a[href="/privacy"]').first()).toBeVisible();
});

test('no horizontal overflow at 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.locator('#evaluate').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
