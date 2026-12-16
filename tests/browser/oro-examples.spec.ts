import { test, expect } from '@playwright/test';

test('examples page keeps policy and agent QA use cases accessible without live API calls', async ({ page }) => {
  const inferenceRequests: string[] = [];
  page.on('request', req => { if (/systemone|chat\/completions/.test(req.url())) inferenceRequests.push(req.url()); });
  await page.goto('/examples');
  await page.getByRole('tab', { name: /Agent action & claim QA/ }).click();
  await expect(page.getByRole('tabpanel')).toContainText('refund_order');
  expect(inferenceRequests).toEqual([]);
});
