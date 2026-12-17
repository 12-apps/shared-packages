import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-7334's postal-code field, read off the PUBLISHED web build: adopted
 * through the wiring consumer, placed in an address form whose lookup the page
 * answers from a fixed table (`src/pages/postal-code.tsx`), so each outcome
 * has a code of its own. Each state is reached by typing, the way a person
 * reaches it. `HARNESS_SHOTS` names a folder for the screenshots a run gate
 * keeps, at the storefront's widths in light and dark; unset, nothing is shot.
 */
const SHOTS = process.env.HARNESS_SHOTS;

const WIDTHS = [
  { rung: 'xxs', width: 320, height: 568 },
  { rung: 'xs', width: 390, height: 844 },
  { rung: 'lg', width: 1280, height: 800 },
  { rung: 'xlg', width: 1920, height: 1080 },
] as const;

type Mode = 'light' | 'dark';

/** A console error or an uncaught exception on this page is a failure of its own. */
const problems: string[] = [];

test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
  });
});

test.afterEach(() => {
  expect(problems).toEqual([]);
});

async function open(page: Page, mode: Mode): Promise<void> {
  await page.goto(mode === 'dark' ? '/#/postal-code?mode=dark' : '/#/postal-code');
  await expect(page.getByTestId('postal-code-page')).toBeVisible();
}

async function typeCode(page: Page, code: string): Promise<void> {
  await page.getByTestId('place-postal-code').fill(code);
}

async function shoot(page: Page, state: string, mode: Mode): Promise<void> {
  if (!SHOTS) return;
  for (const { rung, width, height } of WIDTHS) {
    await page.setViewportSize({ width, height });
    await page.screenshot({
      path: join(SHOTS, `postal-code-field--${state}`, `${mode}-${rung}-${width}x${height}.png`),
      fullPage: true,
    });
  }
}

for (const mode of ['light', 'dark'] as const) {
  test.describe(`postal-code field (${mode})`, () => {
    test('idle: no status line before a whole code', async ({ page }) => {
      await open(page, mode);
      await expect(page.getByTestId('place-postal-code')).toHaveValue('');
      await typeCode(page, '3161');
      await expect(page.getByTestId('place-postal-code')).toHaveValue('3161');
      await expect(page.getByTestId('place-postal-code-status')).toHaveText('');
      await shoot(page, 'idle', mode);
    });

    test('loading: the line says so while the lookup runs, and the fields below stay put', async ({ page }) => {
      await open(page, mode);
      const idleStreet = await page.getByTestId('place-street').boundingBox();
      await typeCode(page, '22222222');
      await expect(page.getByTestId('place-postal-code')).toHaveValue('22222-222');
      await expect(page.getByTestId('place-postal-code-loading')).toHaveText('Looking the address up');
      await expect(page.getByTestId('place-postal-code')).toHaveAttribute('aria-busy', 'true');
      const loadingStreet = await page.getByTestId('place-street').boundingBox();
      expect(loadingStreet?.y).toBe(idleStreet?.y);
      await shoot(page, 'loading', mode);
    });

    test('found: fills the address and moves the cursor to the number', async ({ page }) => {
      await open(page, mode);
      await typeCode(page, '31615250');
      await expect(page.getByTestId('place-postal-code-found')).toHaveText('Address filled from the postal code');
      await expect(page.getByTestId('place-street')).toHaveValue('Rua Padre Pedro Pinto');
      await expect(page.getByTestId('place-neighborhood')).toHaveValue('Venda Nova');
      await expect(page.getByTestId('place-city')).toHaveValue('Belo Horizonte');
      await expect(page.getByTestId('place-state')).toHaveValue('MG');
      // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
      await expect(page.getByTestId('place-number')).toBeFocused();
      await shoot(page, 'found', mode);
    });

    test('notFound: says so and fills nothing', async ({ page }) => {
      await open(page, mode);
      await typeCode(page, '99999999');
      await expect(page.getByTestId('place-postal-code-notFound')).toHaveText(
        'No address for this postal code: type it below',
      );
      await expect(page.getByTestId('place-street')).toHaveValue('');
      await shoot(page, 'notfound', mode);
    });

    test('failed: says so, fills nothing, and the address can be typed', async ({ page }) => {
      await open(page, mode);
      await typeCode(page, '00000000');
      await expect(page.getByTestId('place-postal-code-failed')).toHaveText(
        'Could not look it up now: type the address',
      );
      await expect(page.getByTestId('place-street')).toHaveValue('');
      await page.getByTestId('place-street').fill('Rua Typed By Hand');
      await expect(page.getByTestId('place-street')).toHaveValue('Rua Typed By Hand');
      await shoot(page, 'failed', mode);
    });

    test('a stale fill is replaced by the next code’s answer', async ({ page }) => {
      await open(page, mode);
      await typeCode(page, '31652360');
      await expect(page.getByTestId('place-street')).toHaveValue('Rua José Cesarino');
      await typeCode(page, '31615250');
      await expect(page.getByTestId('place-postal-code-found')).toBeVisible();
      await expect(page.getByTestId('place-street')).toHaveValue('Rua Padre Pedro Pinto');
      await expect(page.getByTestId('place-neighborhood')).toHaveValue('Venda Nova');
      await shoot(page, 'stale-replaced', mode);
    });
  });
}
