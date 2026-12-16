import { test, expect } from '@playwright/test';

test('miners page shows the install command and copies it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/miners');
  await expect(page.getByLabel('Miner install command')).toHaveText('curl -fsSL https://zils.ai/install.sh | sh');
  await page.getByRole('button', { name: 'Copy install command' }).click();
  await expect(page.getByRole('button', { name: 'Copy install command' })).toContainText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('curl -fsSL https://zils.ai/install.sh | sh');
});
