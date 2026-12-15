import { test, expect, type Page } from '@playwright/test';

async function pickDataset(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Dataset' }).click();
  await page.getByRole('option', { name, exact: true }).click();
}

test('benchmark sorts within a dataset and keeps planned tracks unscored', async ({ page }) => {
  await page.goto('/benchmark');
  const first = page.locator('tbody tr').first();
  await expect(first).toContainText('94.1%');
  await expect(page.getByRole('row', { name: /GPT-6.1 Sol/ })).toContainText('86.3%');
  await page.getByRole('button', { name: 'Macro F1' }).click();
  await expect(first).toContainText('Zils');
  await pickDataset(page, 'Banking77');
  await expect(first).toContainText('94.0%');
  await page.getByRole('button', { name: 'Brier loss' }).click();
  await expect(first).toContainText('0.0993');
  await page.getByRole('button', { name: 'Brier loss' }).click();
  await expect(first).toContainText('TF-IDF');
  await expect(first.locator('td').first()).toHaveText('5');
  await pickDataset(page, 'ABCD');
  await expect(first).toContainText('Opus');
  await pickDataset(page, 'ABCD · 500 actions');
  await expect(page.getByRole('row', { name: /Jev 1.13.0/ })).toContainText('70.6%');
  await expect(page.getByRole('row', { name: /GLiNER2.5-Decide.*Trained/ })).toContainText('60.4%');
  await page.getByRole('button', { name: 'Span' }).click();
  await expect(page.locator('tbody tr td:first-child')).toHaveText(['1', '1', '3']);
  await pickDataset(page, 'Contact details');
  await expect(first).toContainText('GLiNER2-base');
  await expect(page.getByRole('row', { name: /Vela3-mini/ })).toContainText('69.2%');
  await expect(page.getByRole('row', { name: /Vela3-fast/ })).toContainText('66.0%');
  await page.getByRole('button', { name: 'Box' }).click();
  await expect(page.getByRole('row', { name: /Jev 1.14.0/ })).toContainText('0.243');
  await page.getByRole('button', { name: 'Order' }).click();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText(/Order has no published results/)).toBeVisible();
});

test('benchmark track bar stays on one line without horizontal overflow on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/benchmark');
  const metrics = await page.evaluate(() => {
    const bar = document.querySelector('section[aria-label="Results by task"] > div') as HTMLElement | null;
    const stress = Array.from(document.querySelectorAll('a')).find(a => a.textContent?.includes('Stress test'));
    return {
      overflow: bar ? bar.scrollWidth - bar.clientWidth : -1,
      stressHeight: stress ? stress.getBoundingClientRect().height : -1,
    };
  });
  expect(metrics.overflow).toBeLessThanOrEqual(1);
  expect(metrics.stressHeight).toBeLessThan(48);
});

test('stress test changes measured conditions and carries difficulty between tasks', async ({ page }) => {
  await page.goto('/benchmark');
  await page.getByRole('link', { name: 'Stress test' }).click();
  const slider = page.getByRole('slider', { name: 'Difficulty' });
  await expect(slider).toHaveValue('1');
  const first = page.locator('tbody tr').first();
  await expect(first).toContainText('75.3%');
  await slider.press('Home');
  await expect(first).toContainText('86.7%');
  await slider.press('End');
  await expect(first).toContainText('Word TF-IDF');
  await expect(page.getByRole('cell', { name: '1,437' })).toBeVisible();
  await page.getByRole('button', { name: 'Contact details' }).click();
  await expect(slider).toHaveValue('3');
  await expect(page.getByText('False answers', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Original' }).click();
  await expect(first).toContainText('100.0%');
  await page.getByRole('button', { name: 'Evidence sentences' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(first).toContainText('Vela3-fast');
  await page.getByRole('link', { name: 'Structured Decision Index' }).click();
  await expect(page.getByRole('heading', { name: 'Structured Decision Index' })).toBeVisible();
});

test('paired comparison exposes each research task and the coverage caveat', async ({ page }) => {
  await page.goto('/benchmark');
  await page.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Paired comparisons' })).toBeVisible();
  await expect(page.getByText(/Both models missed the 99%/)).toBeVisible();
  await expect(page.getByRole('cell', { name: '2,884' })).toBeVisible();
  for (const task of ['Choice', 'Span', 'Box', 'Match', 'Supersession']) {
    await page.getByRole('link', { name: task, exact: true }).click();
    await expect(page).toHaveURL(new RegExp('#' + task.toLowerCase() + '$'));
  }
  await expect(page.locator('[download]')).toHaveAttribute('href', '/paired-decisions.json');
});

test('agent replays rank repair overhead and false bindings with lower values first', async ({ page }) => {
  await page.goto('/benchmark');
  const first = page.locator('tbody tr').first();
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await expect(first).toContainText('MiniLM');
  await expect(first).toContainText('45.5%');
  await pickDataset(page, 'Python repairs');
  await expect(page.getByRole('row', { name: /d3-mini Q4/ })).toContainText('15,811');
  await page.getByRole('button', { name: 'Input tokens' }).click();
  await expect(first).toContainText('No log');
  await page.getByRole('button', { name: 'Match', exact: true }).click();
  await expect(first).toContainText('Recent by type');
  await page.getByRole('button', { name: 'False binds' }).click();
  await expect(first).toContainText('Unique by type');
  await pickDataset(page, 'Column mapping');
  await expect(first).toContainText('100.0%');
});

test('Keep distinguishes focused questions from issue descriptions', async ({ page }) => {
  await page.goto('/benchmark');
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await pickDataset(page, 'Evidence lines');
  await expect(page.getByRole('row', { name: /Boosted trees/ })).toContainText('57.4%');
  await pickDataset(page, 'Agent intent');
  await expect(page.getByRole('row', { name: /Trees · focused/ })).toContainText('55.3%');
  await expect(page.getByRole('row', { name: /Trees · issue/ })).toContainText('20.4%');
  await expect(page.locator('body')).toContainText('226 cases');
  await pickDataset(page, 'Adapter training');
  await expect(page.locator('tbody tr')).toHaveCount(8);
  await expect(page.getByRole('row', { name: /MiniLM · focus/ })).toContainText('31.1%');
  await expect(page.getByRole('row', { name: /MiniLM \+ 768 · focus/ })).toContainText('27.7%');
});

test('Supersession shows WikiFactDiff, blind memory and raw-chat boundary with lower false links first', async ({ page }) => {
  await page.goto('/benchmark');
  const first = page.locator('tbody tr').first();
  await page.getByRole('button', { name: 'Supersession', exact: true }).click();
  await expect(first).toContainText('Opus 5.5');
  await expect(first).toContainText('89.0%');
  await expect(page.getByRole('row', { name: /Zils d3-mini/ })).toContainText('85.0%');
  await page.getByRole('button', { name: 'False links' }).click();
  await expect(first).toContainText('8');
  await pickDataset(page, 'Memory histories · blind');
  await expect(first).toContainText('98.7%');
  await expect(first).toContainText('0');
  await pickDataset(page, 'LongMemEval · raw chat');
  await expect(page.locator('body')).toContainText('68 cases');
});

test('Supersession playground replays verified examples and switches SDK snippets', async ({ page }) => {
  await page.goto('/benchmark');
  await page.getByRole('button', { name: 'Supersession', exact: true }).click();
  await page.getByRole('link', { name: /Try playground/ }).click();
  await expect(page.getByRole('heading', { name: 'Supersession playground' })).toBeVisible();
  await expect(page.locator('body')).toContainText('Temporary override on r1');
  await page.getByRole('button', { name: 'Duplicate withdrawal' }).click();
  await expect(page.locator('body')).toContainText('Withdraws r1 and r3');
  await page.getByRole('button', { name: 'Show JSON' }).click();
  await expect(page.locator('pre').first()).toContainText('"keep_original": false');
  await page.getByRole('button', { name: 'TypeScript', exact: true }).click();
  await expect(page.locator('body')).toContainText("from '@zils/sdk'");
});
