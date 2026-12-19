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

/** The code's outline colour: the warning orange (red high, blue low) in either mode. */
async function expectWarningOutline(page: Page): Promise<void> {
  const field = page.getByTestId('place-postal-code');
  await expect(field).toHaveAttribute('aria-invalid', 'false');
  const [r, , b] = await page
    .locator('.MuiOutlinedInput-root:has([data-testid="place-postal-code"]) fieldset')
    .evaluate((el) => (getComputedStyle(el).borderColor.match(/\d+/g) ?? []).map(Number));
  expect(r).toBeGreaterThan(200);
  expect(b).toBeLessThan(100);
}

async function shoot(page: Page, state: string, mode: Mode, only?: readonly number[]): Promise<void> {
  if (!SHOTS) return;
  for (const { rung, width, height } of WIDTHS) {
    if (only !== undefined && !only.includes(width)) continue;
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

/**
 * FUT-7335's staff form (`?form=staff`): the code is required, the street
 * search runs by itself, the street's codes are listed for a pick, and "no
 * postal code" is offered. The page presets the street (`&street=`), so each
 * state is reached the way a staff member reaches it: an address with no code.
 */
async function openStaff(page: Page, mode: Mode, street: string): Promise<void> {
  const query = new URLSearchParams({ form: 'staff', street, ...(mode === 'dark' ? { mode } : {}) });
  await page.goto(`/#/postal-code?${query.toString()}`);
  await expect(page.getByTestId('postal-code-page')).toBeVisible();
}

const STAFF_LINE = 'place-cep-line';

for (const mode of ['light', 'dark'] as const) {
  test.describe(`postal-code staff form (${mode})`, () => {
    test('required: says why the code is asked, with the box offered', async ({ page }) => {
      await openStaff(page, mode, '');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText(
        'The courier needs it: type it or the street.',
      );
      await expect(page.getByTestId('place-no-cep')).toBeVisible();
      await shoot(page, 'staff-required', mode);
    });

    test('searching: the line says so while the street is looked up', async ({ page }) => {
      await openStaff(page, mode, 'Rua Lenta');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Looking up the code…');
      await shoot(page, 'staff-searching', mode);
    });

    test('one code: filled from the street', async ({ page }) => {
      await openStaff(page, mode, 'Rua Padre Pedro Pinto');
      await expect(page.getByTestId('place-postal-code')).toHaveValue('31615-250');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Postal code filled from the street');
      await shoot(page, 'staff-filled', mode);
    });

    test('several codes: listed with the host marks, picked by the keyboard', async ({ page }) => {
      await openStaff(page, mode, 'Rua Sete');
      const first = page.getByTestId('place-cep-pick-31615100');
      await expect(first).toHaveAttribute('aria-label', '31615-100 · Rua Sete (até 500/501) · Venda Nova · Belo Horizonte/MG');
      await expect(first).toHaveAttribute('data-harness-stop', 'address');
      await expect(page.getByTestId('place-postal-code')).toHaveValue('');
      await shoot(page, 'staff-candidates', mode);
      await page.getByTestId('place-cep-pick-31615200').press('Enter');
      await expect(page.getByTestId('place-postal-code')).toHaveValue('31615-200');
      await expect(page.getByTestId('place-neighborhood')).toHaveValue('Mantiqueira');
      await expect(page.getByTestId('place-cep-candidates')).toHaveCount(0);
      // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
      // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
      await expect(page.getByTestId('place-number')).toBeFocused();
      await shoot(page, 'staff-picked', mode);
    });

    test('no code for the street: the help line stays, nothing is reported', async ({ page }) => {
      await openStaff(page, mode, 'Rua Nenhuma');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Looking up the code…');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText(
        'The courier needs it: type it or the street.',
      );
      await expect(page.getByTestId('postal-code-reports')).toHaveText('Reports sent: 0');
      await shoot(page, 'staff-none', mode);
    });

    test('limited: says so and reports nothing', async ({ page }) => {
      await openStaff(page, mode, 'Rua Limite');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Too many lookups: type the code.');
      await expect(page.getByTestId('postal-code-reports')).toHaveText('Reports sent: 0');
      await shoot(page, 'staff-limited', mode);
    });

    test('failed: says so and reports once', async ({ page }) => {
      await openStaff(page, mode, 'Rua Falha');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Lookup failed: type the code.');
      await expect(page.getByTestId('postal-code-reports')).toHaveText('Reports sent: 1');
      await shoot(page, 'staff-failed', mode);
    });

    test('no postal code: ticking empties the code and warns; unticking gives it back', async ({ page }) => {
      await openStaff(page, mode, '');
      await page.getByTestId('place-postal-code').fill('3161');
      await page.getByTestId('place-no-cep').locator('input').check();
      await expect(page.getByTestId('place-no-cep-warning')).toHaveText(
        'Without a postal code, the courier will not carry this order.',
      );
      await expect(page.getByTestId('place-postal-code')).toHaveValue('');
      await expect(page.getByTestId('place-postal-code')).toBeDisabled();
      await shoot(page, 'staff-no-postal-code', mode);
      await page.getByTestId('place-no-cep').locator('input').uncheck();
      await expect(page.getByTestId('place-postal-code')).toHaveValue('3161');
      await expect(page.getByTestId('place-no-cep-warning')).toHaveCount(0);
    });
  });
}

/**
 * The staff form never moves under the cursor (FUT-7335 rounds 1 and 2): the
 * lookup's line and the block's share ONE slot under the code, as tall as the
 * tallest line it can show at that width, so the Street field's top is the
 * same in every state the person reaches, and the slot is exactly that one
 * line (no blank line above or below it). 320 and 390 are the phone widths,
 * where a long line would wrap and make the slot two lines tall; 1280 is the desk.
 */
const STAY_PUT = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

/** The street box's offset from the postal code box: a scroll (focus moving to the number on a fill) moves both alike. */
async function streetY(page: Page): Promise<number | undefined> {
  const [street, code] = await Promise.all([
    page.getByTestId('place-street').boundingBox(),
    page.getByTestId('place-postal-code').boundingBox(),
  ]);
  return street && code ? street.y - code.y : undefined;
}
/** A fresh page on another preset street: a hash change alone keeps the form as it was. */
async function reopenStaff(page: Page, street: string): Promise<void> {
  await page.goto('about:blank');
  await openStaff(page, 'light', street);
}

/** One line of the slot: the line and its own margin (the theme's caption line). */
const ONE_LINE_PX = 22;
/** The line sits on the box: the stack's own spacing (measured 0 px), never a blank line. */
const SINGLE_GAP_PX = 4;

/** The gap from a shown line to the box under it: the stack's own, never a blank line. */
async function gapToBox(page: Page, line: string): Promise<number> {
  const said = await page.getByTestId(line).boundingBox();
  const box = await page.getByTestId('place-no-cep').boundingBox();
  return (box?.y ?? 0) - ((said?.y ?? 0) + (said?.height ?? 0));
}

const slotHeight = async (page: Page): Promise<number | undefined> =>
  (await page.getByTestId('place-postal-code-status').boundingBox())?.height;

for (const { width, height } of STAY_PUT) {
  test.describe(`postal-code staff form stays put at ${width}`, () => {
    /** The Street field's top and the slot's height in the help state: every other state must match them. */
    async function helpState(page: Page): Promise<{ readonly y: number | undefined; readonly slot: number | undefined }> {
      await page.setViewportSize({ width, height });
      await openStaff(page, 'light', '');
      await expect(page.getByTestId(STAFF_LINE)).toBeVisible();
      const y = await streetY(page);
      const slot = await slotHeight(page);
      // The slot is the help line's cell (the line and its own margin), no more: no blank line around it.
      expect(slot).toBe((await page.getByTestId(STAFF_LINE).locator('..').boundingBox())?.height);
      expect(y).toBeDefined();
      return { y, slot };
    }

    async function steady(page: Page, help: { readonly y: number | undefined; readonly slot: number | undefined }): Promise<void> {
      expect(await streetY(page)).toBe(help.y);
      expect(await slotHeight(page)).toBe(help.slot);
    }

    test('one line: every line the slot can show fits one line, and the line shown sits on the box', async ({ page }) => {
      const help = await helpState(page);
      const held = await page
        .getByTestId('place-postal-code-status')
        .locator(':scope > [aria-hidden="true"]')
        .evaluateAll((cells) =>
          cells.map((cell) => {
            // The cells stretch to the row; the message inside is what wraps or not.
            const message = cell.firstElementChild ?? cell;
            const lineHeight = Number.parseFloat(getComputedStyle(message).lineHeight);
            return { line: cell.textContent, lines: Math.round(message.getBoundingClientRect().height / lineHeight) };
          }),
        );
      expect(held.length).toBeGreaterThan(1);
      expect(held.filter(({ lines }) => lines !== 1)).toEqual([]);
      expect(help.slot).toBe(ONE_LINE_PX);
      expect(await gapToBox(page, STAFF_LINE)).toBeLessThanOrEqual(SINGLE_GAP_PX);
      await typeCode(page, '31615250');
      await expect(page.getByTestId('place-postal-code-found')).toBeVisible();
      expect(await gapToBox(page, 'place-postal-code-found')).toBeLessThanOrEqual(SINGLE_GAP_PX);
    });

    test('a typed code: the first digit, the lookup found, not found, failed, and the code cleared', async ({ page }) => {
      const help = await helpState(page);
      await typeCode(page, '3');
      await expect(page.getByTestId(STAFF_LINE)).toHaveCount(0);
      await steady(page, help);
      await typeCode(page, '31615250');
      await expect(page.getByTestId('place-postal-code-found')).toBeVisible();
      await steady(page, help);
      await typeCode(page, '99999999');
      await expect(page.getByTestId('place-postal-code-notFound')).toBeVisible();
      await steady(page, help);
      await typeCode(page, '00000000');
      await expect(page.getByTestId('place-postal-code-failed')).toBeVisible();
      await steady(page, help);
      await typeCode(page, '');
      await expect(page.getByTestId(STAFF_LINE)).toBeVisible();
      await steady(page, help);
    });

    test('a street search: searching, filled and its lookup, none, limited, failed', async ({ page }) => {
      const help = await helpState(page);
      await reopenStaff(page, 'Rua Lenta');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Looking up the code…');
      await steady(page, help);
      await reopenStaff(page, 'Rua Padre Pedro Pinto');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Postal code filled from the street');
      await steady(page, help);
      await reopenStaff(page, 'Rua Nenhuma');
      await expect(page.getByTestId('place-street')).toHaveValue('Rua Nenhuma');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText(
        'The courier needs it: type it or the street.',
      );
      await steady(page, help);
      await reopenStaff(page, 'Rua Limite');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Too many lookups: type the code.');
      await steady(page, help);
      await reopenStaff(page, 'Rua Falha');
      await expect(page.getByTestId(STAFF_LINE)).toHaveText('Lookup failed: type the code.');
      await steady(page, help);
    });

    test('a pick from the list, and "no postal code" ticked and unticked', async ({ page }) => {
      const help = await helpState(page);
      await reopenStaff(page, 'Rua Sete');
      await page.getByTestId('place-cep-pick-31615200').click();
      await expect(page.getByTestId('place-postal-code')).toHaveValue('31615-200');
      await expect(page.getByTestId('place-cep-candidates')).toHaveCount(0);
      await steady(page, help);
      await reopenStaff(page, '');
      await typeCode(page, '3161');
      await page.getByTestId('place-no-cep').locator('input').check();
      await expect(page.getByTestId('place-no-cep-warning')).toBeVisible();
      // The warning is the person's own doing and pushes the form; the slot itself does not change.
      expect(await slotHeight(page)).toBe(help.slot);
      await page.getByTestId('place-no-cep').locator('input').uncheck();
      await expect(page.getByTestId('place-no-cep-warning')).toHaveCount(0);
      await steady(page, help);
    });
  });
}

/**
 * FUT-7366: the staff field's "A pedido" step (`&search=onRequest`). Nothing is
 * searched by itself; a trailing button opens the step: a bottom sheet under
 * 600 px, an inline panel above. Run at the two phone widths and the desk,
 * light and dark.
 */
const STEP = {
  trigger: 'place-cep-search-open',
  street: 'place-cep-search-street',
  town: 'place-cep-search-town',
  stateCode: 'place-cep-search-state',
  stateNeeded: 'place-cep-search-state-needed',
  go: 'place-cep-search-go',
  line: 'place-cep-search-line',
  none: 'place-cep-search-none',
  step: 'place-cep-search',
} as const;

async function openRequest(page: Page, mode: Mode, street: string, extra: Record<string, string> = {}): Promise<void> {
  const query = new URLSearchParams({ form: 'staff', search: 'onRequest', street, ...extra, ...(mode === 'dark' ? { mode } : {}) });
  await page.goto('about:blank');
  await page.goto(`/#/postal-code?${query.toString()}`);
  await expect(page.getByTestId('postal-code-page')).toBeVisible();
}

/**
 * The trigger's word shows whole and clear of the label, with the host's real
 * words (FUT-7366 round 2): the button sits on its own line under the field,
 * so no word is cut at 320 or any other width.
 */
for (const mode of ['light', 'dark'] as const) {
  for (const { width, height } of WIDTHS) {
    for (const words of ['admin', 'long'] as const) {
      test(`the trigger shows the ${words} words whole, clear of the label (${mode}, ${width})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openRequest(page, mode, 'Rua Sete', { words });
        const trigger = page.getByTestId(STEP.trigger);
        const label = await page.locator('label[for="place-postal-code"]').boundingBox();
        const box = await trigger.boundingBox();
        expect(label && box).toBeTruthy();
        if (!label || !box) return;
        expect(box.y).toBeGreaterThanOrEqual(label.y + label.height);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: the word is cut when its box is narrower than its text, at the width under test.
        const cut = await trigger.evaluate((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
        expect(cut).toBe(false);
        const text = await trigger.innerText();
        expect(text).toBe(words === 'admin' ? 'Não sei o CEP' : 'I do not know the postal code');
        await shoot(page, `request-${words}-word`, mode, [width]);
      });
    }
  }
}

/**
 * FUT-7349's CEP doubt (`?form=doubt`): a code that names another street than
 * the typed one. `01310100` is Avenida Paulista in São Paulo, the form holds a
 * street of Belo Horizonte, so it is in doubt; `99999999` found nothing and
 * `00000000` failed, and neither is ever held. A fresh load per state: the
 * mode (`live` or `onSave`) is the host's config, read once.
 */
const DOUBT = 'place-cep-doubt';
const SAVE_DOUBT = 'place-cep-save-doubt';

async function openDoubt(page: Page, mode: Mode, params: { readonly street: string; readonly code?: string; readonly check?: 'live' | 'onSave' }): Promise<void> {
  const query = new URLSearchParams({
    form: 'doubt',
    street: params.street,
    code: params.code ?? '01310100',
    check: params.check ?? 'live',
    ...(mode === 'dark' ? { mode } : {}),
  });
  await page.goto('about:blank');
  await page.goto(`/#/postal-code?${query.toString()}`);
  await expect(page.getByTestId('postal-code-page')).toBeVisible();
}

for (const mode of ['light', 'dark'] as const) {
  for (const { width, height } of STAY_PUT) {
    test.describe(`postal-code search on request (${mode}, ${width})`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height });
      });

      test('nothing runs by itself; the button opens the step on Rua, with the town and Enter', async ({ page }) => {
        await openRequest(page, mode, 'Rua Sete');
        await expect(page.getByTestId(STEP.trigger)).toHaveText('Find it');
        await expect(page.getByTestId(STEP.step)).toHaveCount(0);
        // eslint-disable-next-line test-flakiness/no-unconditional-wait -- a negative: nothing may run by itself, so the settle window (600 ms) has to pass.
        await page.waitForTimeout(900);
        await expect(page.getByTestId('place-cep-candidates')).toHaveCount(0);
        await shoot(page, 'request-closed', mode, width === 1280 ? [1280, 1920] : [width]);
        await page.getByTestId(STEP.trigger).click();
        // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
        await expect(page.getByTestId(STEP.street)).toBeFocused();
        await expect(page.getByTestId(STEP.street)).toHaveValue('Rua Sete');
        await expect(page.getByTestId(STEP.town)).toHaveValue('Belo Horizonte');
        await shoot(page, 'request-open', mode, width === 1280 ? [1280, 1920] : [width]);
        await page.getByTestId(STEP.street).press('Enter');
        await expect(page.getByTestId('place-cep-candidates')).toBeVisible();
        await shoot(page, 'request-results', mode, width === 1280 ? [1280, 1920] : [width]);
      });

      test('Cidade and UF share one row; a town without UF searches the street and asks for the UF', async ({ page }) => {
        await openRequest(page, mode, 'Rua Sete');
        await page.getByTestId(STEP.trigger).click();
        const town = page.getByTestId(STEP.town);
        const uf = page.getByTestId(STEP.stateCode);
        await expect(uf).toHaveValue('MG');
        const townBox = await town.boundingBox();
        const ufBox = await uf.boundingBox();
        expect(townBox && ufBox).toBeTruthy();
        if (!townBox || !ufBox) return;
        expect(Math.abs(ufBox.y - townBox.y)).toBeLessThan(2);
        expect(ufBox.x).toBeGreaterThan(townBox.x + townBox.width);
        expect(ufBox.width).toBeLessThan(townBox.width);
        expect(ufBox.x + ufBox.width).toBeLessThanOrEqual(width);
        // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: no part of the step overflows the width under test.
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        expect(overflow).toBe(false);
        await shoot(page, 'request-state', mode, [width]);
        await uf.fill('');
        await page.getByTestId(STEP.go).click();
        const hint = page.getByTestId(STEP.stateNeeded);
        await expect(hint).toHaveText('Preencha a UF para buscar nesta cidade.');
        await expect(page.getByTestId('place-cep-candidates')).toBeVisible();
        const hintBox = await hint.boundingBox();
        expect(hintBox).toBeTruthy();
        if (hintBox) expect(hintBox.x + hintBox.width).toBeLessThanOrEqual(width);
        await shoot(page, 'request-state-needed', mode, [width]);
      });

      test('a pick fills the address, closes the step and moves to the number', async ({ page }) => {
        await openRequest(page, mode, 'Rua Sete');
        await page.getByTestId(STEP.trigger).click();
        await page.getByTestId(STEP.go).click();
        await page.getByTestId('place-cep-pick-31615200').click();
        await expect(page.getByTestId('place-postal-code')).toHaveValue('31615-200');
        await expect(page.getByTestId('place-neighborhood')).toHaveValue('Mantiqueira');
        await expect(page.getByTestId(STEP.step)).toHaveCount(0);
        await expect(page.getByTestId(STAFF_LINE)).toHaveText('Postal code filled from the street');
        // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
        await expect(page.getByTestId('place-number')).toBeFocused();
        await shoot(page, 'request-filled', mode, width === 1280 ? [1280, 1920] : [width]);
      });

      test('one code is taken by itself', async ({ page }) => {
        await openRequest(page, mode, 'Rua Padre Pedro Pinto');
        await page.getByTestId(STEP.trigger).click();
        await page.getByTestId(STEP.go).click();
        await expect(page.getByTestId('place-postal-code')).toHaveValue('31615-250');
        await expect(page.getByTestId(STEP.step)).toHaveCount(0);
      });

      test('none, limited and failed say so inside the step; only a failure is reported', async ({ page }) => {
        const reported = page.getByTestId('postal-code-reports');
        await openRequest(page, mode, 'Rua Nenhuma');
        await page.getByTestId(STEP.trigger).click();
        await page.getByTestId(STEP.go).click();
        await expect(page.getByTestId(STEP.line)).toHaveText('No postal code found for this street');
        await shoot(page, 'request-none', mode, width === 1280 ? [1280, 1920] : [width]);
        await page.getByTestId(STEP.street).fill('Rua Limite');
        await page.getByTestId(STEP.go).click();
        await expect(page.getByTestId(STEP.line)).toHaveText('Too many lookups: type the code.');
        await expect(reported).toHaveText('Reports sent: 0');
        await page.getByTestId(STEP.street).fill('Rua Falha');
        await page.getByTestId(STEP.go).click();
        await expect(page.getByTestId(STEP.line)).toHaveText('Lookup failed: type the code.');
        await expect(reported).toHaveText('Reports sent: 1');
        await shoot(page, 'request-failed', mode, width === 1280 ? [1280, 1920] : [width]);
      });

      test('the failed line reads at 4.5:1 on its own ground, on the sheet and on the panel', async ({ page }) => {
        await openRequest(page, mode, 'Rua Falha');
        await page.getByTestId(STEP.trigger).click();
        await page.getByTestId(STEP.go).click();
        const line = page.getByTestId(STEP.line);
        await expect(line).toHaveText('Lookup failed: type the code.');
        // Polled: the sheet and the alert fade in, so the first reading is a colour on its way.
        const measure = (): Promise<number> => line.evaluate((el) => {
          const rgb = (value: string): number[] => {
            const parts = (value.match(/[\d.]+/g) ?? []).map(Number);
            return value.startsWith('color(srgb') ? parts.map((c, i) => (i < 3 ? c * 255 : c)) : parts;
          };
          const lum = ([r, g, b]: number[]): number => {
            const [x, y, z] = [r, g, b].map((c) => ((c / 255) <= 0.03928 ? c / 255 / 12.92 : (((c / 255) + 0.055) / 1.055) ** 2.4));
            return 0.2126 * x + 0.7152 * y + 0.0722 * z;
          };
          // The ground: every ancestor's background composited, nearest on top, over the page's canvas.
          const ground = (node: Element | null): number[] => {
            const layers: number[][] = [];
            for (let cur = node; cur; cur = cur.parentElement) {
              const color = rgb(getComputedStyle(cur).backgroundColor);
              if (color.length >= 3 && (color[3] ?? 1) > 0) layers.push([color[0] ?? 0, color[1] ?? 0, color[2] ?? 0, color[3] ?? 1]);
            }
            return layers.reduceRight<number[]>(
              (below, [r = 0, g = 0, b = 0, a = 1]) => [r * a + (below[0] ?? 0) * (1 - a), g * a + (below[1] ?? 0) * (1 - a), b * a + (below[2] ?? 0) * (1 - a)],
              [255, 255, 255],
            );
          };
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let text: Element = el;
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if ((node.textContent ?? '').includes('Lookup failed') && node.parentElement) text = node.parentElement;
          }
          const [hi, lo] = [lum(rgb(getComputedStyle(text).color)), lum(ground(text))].sort((a, b) => b - a);
          return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
        });
        await expect.poll(measure).toBeGreaterThanOrEqual(4.5);
      });

      test('"Registrar sem CEP" disables the code; the button gives it back, empty and focused', async ({ page }) => {
        await openRequest(page, mode, 'Rua Sete');
        await page.getByTestId(STEP.trigger).click();
        await page.getByTestId(STEP.none).click();
        await expect(page.getByTestId('place-postal-code')).toBeDisabled();
        await expect(page.getByTestId(STEP.step)).toHaveCount(0);
        await expect(page.getByTestId(STAFF_LINE)).toHaveText('Saved without a postal code');
        await expect(page.getByTestId(STEP.trigger)).toHaveText('Type it');
        await shoot(page, 'request-no-code', mode, width === 1280 ? [1280, 1920] : [width]);
        await page.getByTestId(STEP.trigger).click();
        await expect(page.getByTestId('place-postal-code')).toBeEnabled();
        await expect(page.getByTestId('place-postal-code')).toHaveValue('');
        // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
        await expect(page.getByTestId('place-postal-code')).toBeFocused();
      });

      test('the form does not move when a status line changes (the step closed)', async ({ page }) => {
        await openRequest(page, mode, 'Rua Padre Pedro Pinto');
        const before = await streetY(page);
        const slot = await slotHeight(page);
        await page.getByTestId(STEP.trigger).click();
        await page.getByTestId(STEP.go).click();
        await expect(page.getByTestId(STAFF_LINE)).toHaveText('Postal code filled from the street');
        expect(await streetY(page)).toBe(before);
        expect(await slotHeight(page)).toBe(slot);
      });
    });
  }
}

const reportsSent = (page: Page) => page.getByTestId('postal-code-reports');

for (const mode of ['light', 'dark'] as const) {
  test.describe(`postal-code doubt, live (${mode})`, () => {
    test('raised: names the code’s street and town, with its two answers', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Sete' });
      await expect(page.getByTestId(DOUBT)).toContainText('Postal code 01310100 is Avenida Paulista, São Paulo/SP.');
      await expect(page.getByTestId('place-cep-find')).toBeVisible();
      await expect(page.getByTestId('place-cep-clear')).toBeVisible();
      await expectWarningOutline(page);
      await shoot(page, 'doubt-raised', mode);
    });

    test('several codes: listed, and the pick takes the code’s bairro', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Sete' });
      await page.getByTestId('place-cep-find').click();
      await expect(page.getByTestId('place-cep-candidates')).toBeVisible();
      await shoot(page, 'doubt-candidates', mode);
      await page.getByTestId('place-cep-pick-31615200').click();
      await expect(page.getByTestId('place-neighborhood')).toHaveValue('Mantiqueira');
      await expect(page.getByTestId(DOUBT)).toHaveCount(0);
    });

    test('nothing found: its own line, the doubt stays', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Nenhuma' });
      await page.getByTestId('place-cep-find').click();
      await expect(page.getByTestId('place-cep-found-none')).toHaveText('No postal code found.');
      await expect(page.getByTestId(DOUBT)).toBeVisible();
      await expect(reportsSent(page)).toHaveText('Reports sent: 0');
      await shoot(page, 'doubt-none', mode);
    });

    test('limited: says so and reports nothing', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Limite' });
      await page.getByTestId('place-cep-find').click();
      await expect(page.getByTestId('place-cep-found-limited')).toHaveText('Too many lookups: type the code.');
      await expect(reportsSent(page)).toHaveText('Reports sent: 0');
      await shoot(page, 'doubt-limited', mode);
    });

    test('failed: the failure line, reported once, the code kept and the doubt stays', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Falha' });
      await page.getByTestId('place-cep-find').click();
      await expect(page.getByTestId('place-cep-found-failed')).toHaveText('Lookup failed: type the code.');
      await expect(page.getByTestId('place-cep-found-none')).toHaveCount(0);
      await expect(reportsSent(page)).toHaveText('Reports sent: 1');
      await expect(page.getByTestId('place-postal-code')).toHaveValue('01310100');
      await expect(page.getByTestId(DOUBT)).toBeVisible();
      await shoot(page, 'doubt-failed', mode);
      // The failure is for that question: a street typed drops it.
      await page.getByTestId('place-street').fill('Rua Nenhuma');
      await expect(page.getByTestId('place-cep-found-failed')).toHaveCount(0);
    });

    test('erase the code: only the code goes', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Sete' });
      await page.getByTestId('place-cep-clear').click();
      await expect(page.getByTestId('place-postal-code')).toHaveValue('');
      await expect(page.getByTestId('place-street')).toHaveValue('Rua Sete');
      await expect(page.getByTestId(DOUBT)).toHaveCount(0);
    });
  });

  test.describe(`postal-code doubt, on save (${mode})`, () => {
    test('nothing while filling; the first save is held, the second goes through', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Sete', check: 'onSave' });
      await expect(page.getByTestId('postal-code-page')).toBeVisible();
      await expect(page.getByTestId(DOUBT)).toHaveCount(0);
      await expect(page.getByTestId(SAVE_DOUBT)).toHaveCount(0);

      await page.getByTestId('doubt-save').click();
      await expect(page.getByTestId('doubt-verdict')).toHaveText('Held');
      await expect(page.getByTestId(SAVE_DOUBT)).toHaveText('Postal code 01310100 is Avenida Paulista: save again to keep it.');
      await expect(page.getByTestId('place-cep-find')).toHaveCount(0);
      await expect(page.getByTestId('place-cep-clear')).toHaveCount(0);
      await expectWarningOutline(page);
      await shoot(page, 'doubt-save-held', mode);

      await page.getByTestId('doubt-save').click();
      await expect(page.getByTestId('doubt-verdict')).toHaveText('Saved');
      await expect(page.getByTestId('place-postal-code')).toHaveValue('01310100');
      await expect(reportsSent(page)).toHaveText('Reports sent: 0');
    });

    test('changing the street asks again', async ({ page }) => {
      await openDoubt(page, mode, { street: 'Rua Sete', check: 'onSave' });
      await page.getByTestId('doubt-save').click();
      await expect(page.getByTestId(SAVE_DOUBT)).toBeVisible();
      await page.getByTestId('place-street').fill('Rua Nenhuma');
      await expect(page.getByTestId(SAVE_DOUBT)).toHaveCount(0);
      await page.getByTestId('doubt-save').click();
      await expect(page.getByTestId('doubt-verdict')).toHaveText('Held');
    });

    test.describe('a code that was never held', () => {
      for (const code of ['99999999', '00000000']) {
        test(`${code} goes through at the first save`, async ({ page }) => {
          await openDoubt(page, mode, { street: 'Rua Sete', check: 'onSave', code });
          await page.getByTestId('doubt-save').click();
          await expect(page.getByTestId('doubt-verdict')).toHaveText('Saved');
          await expect(page.getByTestId(SAVE_DOUBT)).toHaveCount(0);
        });
      }
    });
  });
}

/**
 * The doubt never moves the form when its own line changes (PROT-555): the
 * answer line holds the tallest answer's height at every width, so searching,
 * none, limited and failed leave the Street field where the first answer put it.
 * The Street field is measured against the page, not the viewport: an answer
 * scrolls itself into view, and how far the shell has scrolled at the reading
 * depends on timing, not on layout.
 */
for (const { width, height } of STAY_PUT) {
  test.describe(`postal-code doubt stays put at ${width}`, () => {
    test('the answer lines are one line, and swap without moving the form', async ({ page }) => {
      await page.setViewportSize({ width, height });
      const tops: number[] = [];
      for (const [street, line] of [
        ['Rua Lenta', 'place-cep-found-searching'],
        ['Rua Nenhuma', 'place-cep-found-none'],
        ['Rua Limite', 'place-cep-found-limited'],
        ['Rua Falha', 'place-cep-found-failed'],
      ] as const) {
        await openDoubt(page, 'light', { street });
        await page.getByTestId('place-cep-find').click();
        await expect(page.getByTestId(line)).toBeVisible();
        const box = await page.getByTestId(line).boundingBox();
        const lineHeight = await page.getByTestId(line).evaluate((node) => Number.parseFloat(getComputedStyle(node).lineHeight));
        expect(Math.round((box?.height ?? 0) / lineHeight)).toBe(1);
        // The Street field's top against the page's own top, read in one frame:
        // the reveal scrolls the shell, so a viewport y would measure that scroll.
        tops.push(
          await page.evaluate(() => {
            const top = (id: string): number => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().top ?? Number.NaN;
            return top('place-street') - top('postal-code-page');
          }),
        );
      }
      expect(new Set(tops).size).toBe(1);
    });

    test('the doubted code is drawn in the warning colour', async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openDoubt(page, 'light', { street: 'Rua Sete' });
      await expect(page.getByTestId(DOUBT)).toBeVisible();
      await expectWarningOutline(page);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, 'postal-code-field--doubt-warning-tone', `light-${width}x${height}.png`) });
    });
  });
}

/**
 * FUT-7554: `&layout=above` draws the code with its label above the box and
 * ONE reserved status line, in a 240 px column beside a plain field whose
 * label sits above its box too. The two boxes' tops line up; the idle slot is
 * one line high, not a blank gap; and a line that wraps in the narrow column
 * grows the slot by exactly its extra height, so the fields below move only
 * by that much and only while it shows.
 */
const LAYOUT_VIEW = { width: 1280, height: 800 } as const;
const ROOM = 'place-postal-code-status-room';
const WORDS_NOT_FOUND = 'No address for this postal code: type it below';

/** The slot: the grid the reserved room and the shown line share. */
const slotOf = async (page: Page): Promise<number> => (await page.getByTestId(ROOM).locator('..').boundingBox())?.height ?? Number.NaN;
const heightOf = async (page: Page, id: string): Promise<number> => (await page.getByTestId(id).boundingBox())?.height ?? Number.NaN;

async function expectBoxesAligned(page: Page): Promise<void> {
  const [code, neighbour] = await Promise.all([
    page.getByTestId('place-postal-code').boundingBox(),
    page.getByTestId('place-neighbour').boundingBox(),
  ]);
  expect(Math.abs((code?.y ?? Number.NaN) - (neighbour?.y ?? Number.NaN))).toBeLessThanOrEqual(1);
  expect(Math.abs((code?.height ?? Number.NaN) - (neighbour?.height ?? Number.NaN))).toBeLessThanOrEqual(1);
}

/** The label above the box: the form's own label, pointing at the input. */
async function expectLabelAbove(page: Page, text: string): Promise<void> {
  const label = page.locator('label[for="place-postal-code"]');
  await expect(label).toHaveText(text);
  const [said, box] = await Promise.all([label.boundingBox(), page.getByTestId('place-postal-code').boundingBox()]);
  expect((said?.y ?? Number.NaN) + (said?.height ?? Number.NaN)).toBeLessThanOrEqual(box?.y ?? Number.NaN);
}

const LAYOUT_SHOPPER = '/#/postal-code?layout=above';
const layoutStaff = (street: string, words?: string): string =>
  `/#/postal-code?${new URLSearchParams({ form: 'staff', layout: 'above', street, ...(words ? { words } : {}) }).toString()}`;

test.describe('postal-code field: label above, one reserved line, narrow column', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(LAYOUT_VIEW);
  });

  test('shopper: the box lines up with its neighbour, and the idle slot is one line', async ({ page }) => {
    await page.goto(LAYOUT_SHOPPER);
    await expect(page.getByTestId('postal-code-page')).toBeVisible();
    await expectLabelAbove(page, 'Postal code');
    await expectBoxesAligned(page);
    const room = await heightOf(page, ROOM);
    const idleSlot = await slotOf(page);
    const idleStreet = (await streetY(page)) ?? Number.NaN;
    expect(Math.abs(idleSlot - room)).toBeLessThanOrEqual(1);

    // A one-line status fits the room: neither the slot nor the street moves.
    await typeCode(page, '22222222');
    await expect(page.getByTestId('place-postal-code-loading')).toBeVisible();
    expect(Math.abs((await heightOf(page, 'place-postal-code-status')) - room)).toBeLessThanOrEqual(1);
    expect(Math.abs((await slotOf(page)) - idleSlot)).toBeLessThanOrEqual(1);
    expect(Math.abs(((await streetY(page)) ?? Number.NaN) - idleStreet)).toBeLessThanOrEqual(1);
  });

  test('shopper: a failed line that fits one line keeps the slot, and the fields below stay put', async ({ page }) => {
    await page.goto(LAYOUT_SHOPPER);
    await expect(page.getByTestId('postal-code-page')).toBeVisible();
    const idleSlot = await slotOf(page);
    const idleStreet = (await streetY(page)) ?? Number.NaN;
    await typeCode(page, '00000000');
    await expect(page.getByTestId('place-postal-code-failed')).toBeVisible();
    expect(Math.abs((await slotOf(page)) - idleSlot)).toBeLessThanOrEqual(1);
    expect(Math.abs(((await streetY(page)) ?? Number.NaN) - idleStreet)).toBeLessThanOrEqual(1);
  });

  test('shopper: a notFound line that wraps grows the slot by its extra height', async ({ page }) => {
    await page.goto(LAYOUT_SHOPPER);
    await expect(page.getByTestId('postal-code-page')).toBeVisible();
    const idleSlot = await slotOf(page);
    const idleStreet = (await streetY(page)) ?? Number.NaN;
    await typeCode(page, '99999999');
    await expect(page.getByTestId('place-postal-code-notFound')).toBeVisible();
    const shown = await heightOf(page, 'place-postal-code-status');
    // It wraps in 240 px: two lines or more, over the one-line room.
    expect(shown).toBeGreaterThan(idleSlot * 1.5);
    const grownSlot = await slotOf(page);
    expect(Math.abs(grownSlot - shown)).toBeLessThanOrEqual(1);
    expect(Math.abs(((await streetY(page)) ?? Number.NaN) - idleStreet - (grownSlot - idleSlot))).toBeLessThanOrEqual(1);
    await expectBoxesAligned(page);
  });

  test('staff: the box lines up with its neighbour, the slot keeps one line, and a wrapped line grows it', async ({ page }) => {
    // A one-line line (the search running): the slot is the one reserved line, not the tallest ghost.
    await page.goto(layoutStaff('Rua Lenta'));
    await expect(page.getByTestId(STAFF_LINE)).toHaveText('Looking up the code…');
    await expectLabelAbove(page, 'Postal code (required)');
    await expectBoxesAligned(page);
    const room = await heightOf(page, ROOM);
    const oneLineSlot = await slotOf(page);
    expect(Math.abs(oneLineSlot - room)).toBeLessThanOrEqual(1);
    const oneLineStreet = (await streetY(page)) ?? Number.NaN;

    // The notFound line wraps in 240 px: the slot grows to it, and the street by the difference.
    await page.goto('about:blank');
    await page.goto(layoutStaff(''));
    await expect(page.getByTestId('postal-code-page')).toBeVisible();
    await typeCode(page, '99999999');
    await expect(page.getByText(WORDS_NOT_FOUND)).toBeVisible();
    const grownSlot = await slotOf(page);
    expect(grownSlot).toBeGreaterThan(room * 1.5);
    expect(Math.abs(((await streetY(page)) ?? Number.NaN) - oneLineStreet - (grownSlot - oneLineSlot))).toBeLessThanOrEqual(1);
    await expectBoxesAligned(page);
  });

  test('staff: a help line that wraps past the reserve keeps the slot once the lookup runs', async ({ page }) => {
    // `words=longhelp` makes the help line wrap in 240 px whatever the font: idle, the slot is that tall.
    await page.goto(layoutStaff('', 'longhelp'));
    await expect(page.getByTestId('postal-code-page')).toBeVisible();
    // The text's own height: the slot's cells stretch to the row, so their boxes cannot tell one line from two.
    const textHeight = (id: string): Promise<number> =>
      page.getByTestId(id).evaluate((line) => {
        const range = document.createRange();
        range.selectNodeContents(line);
        return range.getBoundingClientRect().height;
      });
    await expect(page.getByTestId(STAFF_LINE)).toHaveText(/^The courier needs the postal code to carry this order/);
    const helpHeight = await textHeight(STAFF_LINE);
    const idleSlot = await slotOf(page);
    const idleStreet = (await streetY(page)) ?? Number.NaN;

    // The code never answers: the one-line lookup line takes the help line's place, and nothing below moves.
    await typeCode(page, '22222222');
    await expect(page.getByTestId('place-postal-code-loading')).toBeVisible();
    expect(helpHeight).toBeGreaterThan((await textHeight('place-postal-code-loading')) * 1.5);
    expect(Math.abs((await slotOf(page)) - idleSlot)).toBeLessThanOrEqual(1);
    expect(Math.abs(((await streetY(page)) ?? Number.NaN) - idleStreet)).toBeLessThanOrEqual(1);
    await expectBoxesAligned(page);
  });
});
