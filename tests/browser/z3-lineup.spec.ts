import { expect, test } from '@playwright/test';

test('/z3 showcase switches across all four lineages cleanly', async ({ page }) => {
  await page.goto('/z3');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Four decision-model lineages/);
  const showcase = page.getByRole('region', { name: 'z3 flagship model explorer' });
  const tabs = showcase.getByRole('tab');
  await expect(tabs).toHaveCount(4);

  await tabs.nth(0).click();
  await expect(showcase).toContainText('0.85B');
  await tabs.nth(1).click();
  await expect(showcase).toContainText('4.54B');
  await tabs.nth(2).click();
  await expect(showcase).toContainText('8.39B');
  await tabs.nth(3).click();
  await expect(showcase).toContainText('26.09B');
});
