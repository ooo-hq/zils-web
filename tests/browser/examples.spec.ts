import { test, expect } from '@playwright/test';

test('support agent workflow walkthrough steps through all six live-traced checks without live inference calls', async ({ page }) => {
  const inferenceRequests: string[] = [];
  page.on('request', req => { if (/systemone|chat\/completions/.test(req.url())) inferenceRequests.push(req.url()); });

  await page.goto('/examples');
  const workflowSteps = page.getByRole('group', { name: 'Support agent workflow steps' }).getByRole('button');
  await expect(workflowSteps).toHaveCount(6);
  await expect(page.getByText('Block prompt-injected refund call before execution')).toBeVisible();

  await workflowSteps.nth(2).click();
  await expect(workflowSteps.nth(2)).toHaveAttribute('aria-current', 'step');
  await expect(page.getByText('Attempt 1 · unverified (99.51%)')).toBeVisible();
  await expect(page.getByText('Attempt 2 · verified (97.08%)')).toBeVisible();

  await workflowSteps.nth(3).click();
  await expect(page.getByText('Send billing updates to finance@acme.example.', { exact: true })).toBeVisible();

  await workflowSteps.nth(5).click();
  await expect(page.getByText(/Temporary override on r1/)).toBeVisible();
  await expect(page.getByText('$0.0000910')).toBeVisible();

  await page.getByRole('button', { name: 'Python' }).first().click();
  await expect(page.getByText('examples/support-agent-workflow/workflow.py')).toBeVisible();
  expect(inferenceRequests).toEqual([]);
});

test('examples inspector switches between all four production use cases without live inference calls', async ({ page }) => {
  const inferenceRequests: string[] = [];
  page.on('request', req => { if (/systemone|chat\/completions/.test(req.url())) inferenceRequests.push(req.url()); });

  await page.goto('/examples');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const tabs = page.getByRole('tablist', { name: 'Decision use cases' }).getByRole('tab');
  await expect(tabs).toHaveCount(4);

  for (const label of ['Support ticket routing', 'Community policy review', 'Agent action & claim QA', 'Catalog & search match']) {
    const tab = page.getByRole('tab', { name: new RegExp(label) });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  }
  expect(inferenceRequests).toEqual([]);
});

test('examples page lists recorded benchmark studies and links to research', async ({ page }) => {
  await page.goto('/examples');
  await expect(page.getByRole('table').first()).toBeVisible();
  await expect(page.locator('a[href="/model"]').first()).toBeVisible();
});

test('examples fit a narrow phone with no horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/examples');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
