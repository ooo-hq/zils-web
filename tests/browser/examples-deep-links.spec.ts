import { test, expect } from '@playwright/test';

const TABS = [
  { name: /Support ticket routing/, kind: 'choice', snippet: 'billing_ops' },
  { name: /Community policy review/, kind: 'noul', snippet: 'yes (violates)' },
  { name: /Agent action & claim QA/, kind: 'noul', snippet: 'yes (contradicted)' },
  { name: /Catalog & search match/, kind: 'score', snippet: 'wrong pack/spec' },
];

for (const { name, kind, snippet } of TABS) {
  test(`selecting ${kind} (${snippet}) tab updates the panel payload`, async ({ page }) => {
    await page.goto('/examples');
    const tab = page.getByRole('tab', { name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    const panel = page.getByRole('tabpanel');
    await expect(panel).toContainText(snippet);
  });
}
