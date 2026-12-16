import { test, expect } from '@playwright/test';

test('homepage replay ledger and Fit specimen never call live model APIs', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/setup', route => { requests++; return route.abort(); });
  await page.route('**/api/playground', route => { requests++; return route.abort(); });
  await page.goto('/#ledger');
  const ledger = page.locator('#ledger');
  await expect(ledger).toBeVisible();
  await expect(ledger).toContainText('500 unseen messages');
  await page.getByRole('tab', { name: 'Wrap a call' }).click();
  await expect(page.getByRole('tab', { name: 'Wrap a call' })).toHaveAttribute('aria-selected', 'true');
  expect(requests).toBe(0);
});

test('mobile homepage ledger fits without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/#ledger');
  const ledger = page.locator('#ledger');
  await expect(ledger).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
