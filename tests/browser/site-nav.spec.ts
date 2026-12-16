import { test, expect, type Page } from '@playwright/test';
import { signIn } from './signed-in';

test.use({ viewport: { width: 1440, height: 900 } });

const navClearsActions = async (page: Page) => {
  const metrics = await page.evaluate(() => {
    const nav = document.querySelector('header nav[aria-label="Main navigation"]')!;
    const logo = document.querySelector('header a[aria-label="Zils home"]')!.getBoundingClientRect();
    const r = nav.getBoundingClientRect();
    const actions = (nav.nextElementSibling ?? nav.parentElement!.nextElementSibling)!.getBoundingClientRect();
    return { afterLogo: r.left - logo.right, room: actions.left - r.right };
  });
  expect(metrics.afterLogo).toBeGreaterThan(0);
  expect(metrics.room).toBeGreaterThan(0);
};

test('signed out: nav sits beside the logo with Sign in and Evaluate a decision', async ({ page }) => {
  await page.goto('/model');
  const header = page.locator('header');
  await expect(header.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', '/sign-in');
  await expect(header.getByRole('link', { name: 'Evaluate a decision', exact: true })).toBeVisible();
  await navClearsActions(page);
});

test('signed in at 1200px: nav still clears the right-hand buttons', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/model');
  await navClearsActions(page);
});

test('signed out on a phone: Menu opens with navigation and Sign in', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/model');
  const header = page.locator('header');
  await expect(header.getByRole('link', { name: 'Evaluate a decision', exact: true })).toBeVisible();
  await header.getByRole('button', { name: 'Menu', exact: true }).click();
  const menu = page.getByRole('group', { name: 'Site menu' });
  await expect(menu.getByRole('link', { name: 'Pricing', exact: true })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', '/sign-in');
});

test('signed in: Account menu replaces Sign in', async ({ page }) => {
  await signIn(page);
  await page.goto('/model');
  const header = page.locator('header');
  await header.getByRole('button', { name: 'Account', exact: true }).click();
  for (const name of ['Your workspace', 'Billing']) await expect(header.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
  await navClearsActions(page);
});

test('no Bittensor link; current page is marked; Research and Network links live in the footer', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.locator('header, footer').getByRole('link', { name: /bittensor/i })).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link')).toHaveText(['Product', 'Examples', 'Benchmarks', 'Pricing', 'Docs']);
  await expect(nav.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', /^https:\/\/docs\.zils\.ai/);
  await expect(nav.getByRole('link', { name: 'Pricing' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
  const footer = page.locator('footer');
  await expect(footer.getByRole('link', { name: 'Research', exact: true })).toHaveAttribute('href', '/model');
  await expect(footer.getByRole('link', { name: 'Miners', exact: true })).toHaveAttribute('href', '/miners');
  await expect(footer.getByRole('link', { name: 'Soup', exact: true })).toHaveAttribute('href', '/soup');
  await expect(footer.getByRole('link', { name: 'Merge', exact: true })).toHaveAttribute('href', '/merge');
  await expect(footer.getByRole('link', { name: 'Discord', exact: true })).toHaveAttribute('href', /^https:\/\/discord\.gg\//);
});

test('footer sits at the bottom of a short page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  await page.goto('/contact');
  const bottom = await page.locator('footer').evaluate(el => el.getBoundingClientRect().bottom + window.scrollY);
  expect(Math.abs(bottom - (await page.evaluate(() => document.documentElement.scrollHeight)))).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThanOrEqual(1600);
});

test('wordmark is never uppercase', async ({ page }) => {
  await page.goto('/model');
  for (const scope of ['header', 'footer']) {
    const mark = page.locator(scope).getByRole('link', { name: 'Zils home' }).locator('span').first();
    expect(await mark.evaluate(el => getComputedStyle(el).textTransform)).toBe('none');
  }
});

test.describe('mobile menu', () => {
  test.use({ viewport: { width: 375, height: 800 } });
  test('opens, lists links, navigates, closes on Escape', async ({ page }) => {
    await page.goto('/pricing');
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    const panel = page.getByRole('group', { name: 'Site menu' });
    await expect(panel.getByRole('link', { name: 'Pricing' })).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(menu).toBeFocused();
    await menu.click();
    await page.getByRole('group', { name: 'Site menu' }).getByRole('link', { name: 'Examples' }).click();
    await expect(page).toHaveURL(/\/examples$/);
    await expect(page.getByRole('group', { name: 'Site menu' })).toHaveCount(0);
  });
  test('outside click closes it', async ({ page }) => {
    await page.goto('/model');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.mouse.click(300, 600);
    await expect(page.getByRole('group', { name: 'Site menu' })).toHaveCount(0);
  });
  for (const signedIn of [false, true]) test(`no horizontal overflow at 320px (${signedIn ? 'signed in' : 'signed out'})`, async ({ page }) => {
    if (signedIn) await signIn(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/model');
    await expect(page.locator('header').getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test('Menu button is hidden at 1440px', async ({ page }) => {
  await page.goto('/model');
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
});
