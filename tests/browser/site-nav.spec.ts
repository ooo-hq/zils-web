import { test, expect, type Page } from '@playwright/test';
import { signIn } from './signed-in';

test.use({ viewport: { width: 1440, height: 900 } });

// Since e54b6f1 (28 Nov 2026) the nav sits beside the logo, 40px after it (its 28px margin and the header's 12px gap), instead of centered: centered, it ran
// into the right-hand buttons at 1200-1280px. Returns the gap after the logo and the room left before those buttons.
const placed = (page: Page) => page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Main navigation"]')!;
  const logo = document.querySelector('header a[aria-label="Zils home"]')!.getBoundingClientRect();
  const r = nav.getBoundingClientRect();
  return { afterLogo: r.left - logo.right, room: nav.nextElementSibling!.getBoundingClientRect().left - r.right };
});
const besideLogo = async (page: Page) => {
  const { afterLogo, room } = await placed(page);
  expect(Math.abs(afterLogo - 40)).toBeLessThanOrEqual(2);
  expect(room).toBeGreaterThan(0);
};

test('signed out: nav beside the logo and one Get started, no separate Sign in', async ({ page }) => {
  await page.goto('/model');
  const header = page.locator('header');
  await expect(header.getByRole('link', { name: 'Get started', exact: true })).toHaveAttribute('href', '/sign-in');
  await expect(header.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
  await besideLogo(page);
});

test('signed in at 1200px, the narrowest width with the nav: it still clears the right-hand buttons', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/model');
  await besideLogo(page);
});

test('signed out on a phone: Get started in the header, no Sign in in the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/model');
  const header = page.locator('header');
  await expect(header.getByRole('link', { name: 'Get started', exact: true })).toBeVisible();
  await header.getByRole('button', { name: 'Menu', exact: true }).click();
  const menu = page.getByRole('group', { name: 'Site menu' });
  await expect(menu.getByRole('link', { name: 'Pricing', exact: true })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
});

test('signed in: nav beside the logo, Account menu replaces Get started', async ({ page }) => {
  await signIn(page);
  await page.goto('/model');
  const header = page.locator('header');
  await header.getByRole('button', { name: 'Account', exact: true }).click();
  for (const name of ['Your workspace', 'Billing']) await expect(header.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: 'Get started', exact: true })).toHaveCount(0);
  await expect(header.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
  await besideLogo(page);
});

test('no Bittensor link; current page is marked; Research lives in the footer', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page.locator('header, footer').getByRole('link', { name: /bittensor/i })).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link')).toHaveText(['Z3', 'Examples', 'Soup', 'Merge', 'Miners', 'Pricing', 'Contact', 'Docs']);
  await expect(nav.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', /^https:\/\/docs\.zils\.ai/);
  await expect(nav.getByRole('link', { name: 'Pricing' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
  await expect(nav.getByRole('link', { name: 'Research' })).toHaveCount(0);
  const footer = page.getByRole('navigation', { name: 'Footer' });
  await expect(footer.getByRole('link', { name: 'Research', exact: true })).toHaveAttribute('href', '/model');
  for (const name of ['Z3', 'Bases', 'Roadmap']) await expect(footer.getByRole('link', { name, exact: true })).toHaveCount(0);
});

test('/soup and /merge are in the header and mark themselves current', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  for (const [path, label] of [['/soup', 'Soup'], ['/merge', 'Merge']]) {
    await page.goto(path);
    await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
  }
});

test('footer sits at the bottom of a short page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  await page.goto('/contact');
  const bottom = await page.locator('footer').evaluate(el => el.getBoundingClientRect().bottom + window.scrollY);
  expect(Math.abs(bottom - (await page.evaluate(() => document.documentElement.scrollHeight)))).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(1600);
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
    await expect(panel.getByRole('link')).toHaveText(['Z3', 'Examples', 'Soup', 'Merge', 'Miners', 'Pricing', 'Contact', 'Docs']);
    await expect(panel.getByRole('link', { name: 'Pricing' })).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(menu).toBeFocused();
    await menu.click();
    await page.getByRole('group', { name: 'Site menu' }).getByRole('link', { name: 'Miners' }).click();
    await expect(page).toHaveURL(/\/miners$/);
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
    await expect(page.locator('header').getByRole(signedIn ? 'button' : 'link', { name: signedIn ? 'Account' : 'Get started', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const r = await page.locator('header.zs').evaluate(h => [h.scrollWidth, h.clientWidth]);
    expect(r[0]).toBeLessThanOrEqual(r[1]);
  });
});

test('Menu button is hidden at 1440px', async ({ page }) => {
  await page.goto('/model');
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
});

test('Discord icon link sits next to the theme toggle', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pricing');
    const discord = page.locator('header').getByRole('link', { name: 'Discord', exact: true });
    await expect(discord).toBeVisible();
    await expect(discord).toHaveAttribute('href', /^https:\/\/discord\.gg\//);
    await expect(discord.locator('svg')).toHaveCount(1);
    const next = await discord.evaluate((el) => el.nextElementSibling?.getAttribute('title'));
    expect(next).toBe('Change color theme');
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.locator('header').getByRole('link', { name: 'Discord', exact: true })).toBeHidden();
});
