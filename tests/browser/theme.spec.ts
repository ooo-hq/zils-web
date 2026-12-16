import { test, expect } from '@playwright/test';

test('redesigned pages render on the light-first canvas without page errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  for (const route of ['/', '/model', '/pricing', '/contact']) {
    await page.goto(route);
    await expect(page.locator('[data-theme="light"]').first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('unreadable storage falls back without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      if (key === 'zils-theme') throw new DOMException('Storage disabled', 'SecurityError');
      return getItem.call(this, key);
    };
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('[data-theme="light"]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('mobile pages render cleanly without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  for (const route of ['/', '/model', '/playground', '/train', '/contact']) {
    await page.goto(route);
    await expect(page.locator('[data-theme="light"]').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
