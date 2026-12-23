import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * WHAT THE BROWSER PAINTED, IN NUMBERS — the form batch.
 *
 * Read off the react-native-web render of the PUBLISHED native build and
 * compared with the tables the web MUI build reads (`Input.metrics.ts`,
 * `Select.metrics.ts`, `Switch.metrics.ts`, `Checkbox.metrics.ts`,
 * `Slider.metrics.ts`).
 *
 * The interaction tests pin the CONTRACT as well as the paint: a native
 * `Switch` and `Checkbox` call `onChange(event, checked)` with
 * `event.target.checked`, and a native `Select` calls `onChange(event, option)`
 * with `event.target.value` — the shapes MUI hands a web screen, so a screen
 * written against the web keeps working when it is bundled by Metro.
 *
 * The test ids are the WEB's, exactly: only the `<input>` is named on both
 * renderers, so an `Input`'s label and helper are found by their text, while
 * `Switch` and `Checkbox` do name their container and helper.
 */
const SWITCH_SIZES = {
  xs: { width: 34, height: 18 },
  sm: { width: 42, height: 22 },
  md: { width: 50, height: 26 },
  lg: { width: 58, height: 30 },
  xl: { width: 66, height: 34 },
} as const;

const SLIDER_RAILS = { xs: 4, sm: 6, md: 8, lg: 10, xl: 12 } as const;

const DANGER = 'rgb(211, 47, 47)';

const px = async (locator: Locator, property: string): Promise<number> =>
  Number.parseFloat(await locator.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property));

/** Presses on the middle of `target` and carries the pointer `share` of the rail along it. */
async function dragBy(page: Page, target: Locator, share: number, rail: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const [from, along] = [await target.boundingBox(), await rail.boundingBox()];
  if (!from || !along) throw new Error('the slider is not on the page');
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + share * along.width, y, { steps: 8 });
  await page.mouse.up();
}

async function openGallery(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('gallery')).toBeVisible();
}

async function openAt(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 700 });
  await openGallery(page);
}

const openAt320 = (page: Page): Promise<void> => openAt(page, 320);

async function boxOf(page: Page, testId: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.getByTestId(testId).boundingBox();
  if (box === null) throw new Error(`${testId} is not drawn`);
  return box;
}

test.describe('the form components of the native build', () => {
  test('renders every form section', async ({ page }) => {
    await openGallery(page);
    for (const section of ['section-input', 'section-form', 'section-select', 'section-toggles', 'section-slider']) {
      await expect(page.getByTestId(section)).toBeVisible();
    }
    await page.getByTestId('section-input').screenshot({ path: 'test-results/form-input.png' });
    await page.getByTestId('section-form').screenshot({ path: 'test-results/form-form.png' });
    await page.getByTestId('section-select').screenshot({ path: 'test-results/form-select.png' });
    await page.getByTestId('section-toggles').screenshot({ path: 'test-results/form-toggles.png' });
    await page.getByTestId('section-slider').screenshot({ path: 'test-results/form-slider.png' });
  });

  test('Input takes what is typed and shows its label and helper', async ({ page }) => {
    await openGallery(page);
    const field = page.getByTestId('input-basic');
    await field.fill('Thompson');
    await expect(page.getByTestId('input-basic-value')).toHaveText('Valor: Thompson');
    // Neither renderer names the helper line, so it is found by its words.
    const helper = page.getByTestId('section-input').getByText('Campo obrigatório');
    await expect(helper).toBeVisible();
    await expect(helper).toHaveCSS('color', DANGER);
    await expect(page.getByTestId('input-disabled')).toBeDisabled();
  });

  test('a Form label names its Input and focuses it, across two entries of the tarball', async ({ page }) => {
    await openGallery(page);
    await page.getByTestId('form-name-field-label').click();
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(page.getByTestId('form-name-input')).toBeFocused();
    await page.getByTestId('form-cep-label').click();
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(page.getByTestId('form-cep-input')).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'CEP' })).toHaveAttribute('aria-describedby', 'form-cep-status');
    await expect(page.getByTestId('form-name-field-message')).toHaveCSS('color', DANGER);
    // The label's 4 above the control, as the web's margin.
    expect(await px(page.getByTestId('form-cep-label'), 'margin-bottom')).toBe(4);
  });

  test('a Label names its Input and focuses it, across two entries of the tarball', async ({ page }) => {
    await openGallery(page);
    await page.getByTestId('form-table-label').click();
    const field = page.getByRole('textbox', { name: 'Mesa *' });
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('data-testid', 'form-table-input');
    await page.keyboard.type('12');
    await expect(field).toHaveValue('12');
  });

  // The next ones measure Chromium's flexbox, not Yoga: a device's own layout is not proven here.
  test('two Form fields side by side fit a 320 screen, and so do two FormControls', async ({ page }) => {
    await openAt320(page);
    for (const [row, one, two] of [
      ['form-pair', 'form-first-field', 'form-last-field'],
      ['form-control-pair', 'form-control-one', 'form-control-two'],
    ] as const) {
      const [line, first, last] = [await boxOf(page, row), await boxOf(page, one), await boxOf(page, two)];
      expect(first.width).toBeGreaterThan(100);
      expect(last.width).toBeGreaterThan(100);
      expect(first.x + first.width).toBeLessThanOrEqual(last.x);
      expect(last.x + last.width).toBeLessThanOrEqual(line.x + line.width + 1);
    }
  });

  for (const width of [320, 390]) {
    test(`a long Label gives way to the control beside it at ${width}, and a short one stays whole`, async ({ page }) => {
      await openAt(page, width);
      for (const id of ['words', 'email']) {
        const [row, label, control] = [
          await boxOf(page, `label-${id}-row`),
          await boxOf(page, `label-${id}`),
          await boxOf(page, `label-${id}-control`),
        ];
        expect(control.width, id).toBeGreaterThan(20);
        expect(control.x + control.width, id).toBeLessThanOrEqual(row.x + row.width + 1);
        expect(label.x + label.width, id).toBeLessThanOrEqual(control.x);
        for (const part of await page.getByTestId(`label-${id}`).locator('> *').all()) {
          const drawn = (await part.boundingBox())!;
          expect(drawn.x + drawn.width, id).toBeLessThanOrEqual(label.x + label.width);
        }
      }
      const [alone, short] = [await boxOf(page, 'label-alone'), await boxOf(page, 'label-short')];
      expect(short.width).toBeCloseTo(alone.width, 0);
      const [row, field] = [await boxOf(page, 'label-short-row'), await boxOf(page, 'label-short-field')];
      expect(field.x + field.width).toBeLessThanOrEqual(row.x + row.width + 1);
    });
  }

  test('a Label in capitals stays in the row with its Button at 320, and one with a width keeps to it', async ({ page }) => {
    await openAt320(page);
    for (const id of ['shop', 'given']) {
      const inRow = async (): Promise<number> => {
        const [row, control] = [await boxOf(page, `label-${id}-row`), await boxOf(page, `label-${id}-control`)];
        return control.x + control.width - (row.x + row.width);
      };
      await expect.poll(inRow, id).toBeLessThanOrEqual(1);
    }
    expect((await boxOf(page, 'label-given')).width).toBe(100);
  });

  for (const [id, words] of [
    ['wide', 'Acompanhamento do pedido'],
    ['bold', 'Pagamento comum'],
    ['loading', 'Rua e número'],
    ['capitals', 'Nome do estabelecimento'],
  ] as const) {
    test(`a Label beside a field that never gives way wraps between its words and breaks none: ${id}`, async ({ page }) => {
      await openAt320(page);
      /** The lines each word is drawn on: two when it is broken; and those of them all. */
      const lines = (): Promise<{ each: number[]; all: number }> =>
        page.getByTestId(`label-held-${id}`).getByText(words, { exact: true }).evaluate((element) => {
          const text = element.firstChild!;
          const tops = [...text.textContent!.matchAll(/\S+/g)].map(({ index, 0: word }) => {
            const range = document.createRange();
            range.setStart(text, index);
            range.setEnd(text, index + word.length);
            return [...new Set(Array.from(range.getClientRects(), ({ top }) => Math.round(top)))];
          });
          return { each: tops.map((of) => of.length), all: new Set(tops.flat()).size };
        });
      await expect.poll(async () => (await lines()).all).toBeGreaterThan(1);
      expect((await lines()).each).toEqual(words.split(' ').map(() => 1));
    });
  }

  // What each may not break, as Chromium lays it out.
  for (const [id, whole] of [
    ['price', ['R$\u00a01.234,56']],
    ['code', ['CNPJ', '12.345.678/0001-', '90']],
    ['hyphen', ['Auto-', 'atendimento', 'loja']],
    ['dash', ['Segunda\u2013', 'sexta', 's\u00e1bado\u2013', 'domingo']],
    ['japanese', ['\u304a']],
    ['slash', ['Entrada/Sa\u00edda', 'caixa']],
    ['amount', ['Saldo', 'atual', '(-1.234,56)']],
    ['nested', ['Endere\u00e7o', 'restaurante']],
    ['unread', ['Total', 'R$\u00a01.234,56']],
    ['margin', ['Nome', 'respons\u00e1vel']],
    ['text', ['Total', 'pedido', 'R$', '89,90']],
    ['element', ['Novo', 'local']],
    ['start', ['Nome', 'respons\u00e1vel']],
    ['gap', ['Nome', 'local', '*']],
  ] as const) {
    test(`a Label keeps its pieces whole and its control in the row at 320: ${id}`, async ({ page }) => {
      await openAt320(page);
      const row = await boxOf(page, `label-piece-${id}-row`);
      await expect
        .poll(async () => {
          const control = await boxOf(page, `label-piece-${id}-control`);
          return control.x + control.width - (row.x + row.width);
        })
        .toBeLessThanOrEqual(1);
      /** On how many lines each piece is drawn, and how far the words reach past the label's box. */
      const drawn = await page.getByTestId(`label-tight-${id}`).evaluate((label, pieces) => {
        /** Every character drawn, whichever text holds it: a piece may cross from one into another. */
        const drawnAt: { letter: string; top: number; right: number }[] = [];
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node.parentElement!.closest('[aria-hidden="true"]')) continue;
          [...node.textContent!].forEach((letter, at) => {
            const range = document.createRange();
            range.setStart(node!, at);
            range.setEnd(node!, at + 1);
            const rect = Array.from(range.getClientRects()).at(-1);
            drawnAt.push({ letter, top: Math.round(rect?.top ?? 0), right: rect?.right ?? 0 });
          });
        }
        const words = drawnAt.map(({ letter }) => letter).join('');
        const lines = Object.fromEntries(
          pieces.map((piece): [string, number] => {
            const at = words.indexOf(piece);
            const letters = at < 0 ? [] : drawnAt.slice(at, at + piece.length);
            return [piece, new Set(letters.map(({ top }) => top)).size];
          }),
        );
        const past = Math.max(...drawnAt.map(({ right }) => right)) - label.getBoundingClientRect().right;
        return { lines, past };
      }, [...whole]);
      expect(drawn.lines).toEqual(Object.fromEntries(whole.map((piece) => [piece, 1])));
      expect(drawn.past).toBeLessThanOrEqual(1);
    });
  }

  /** At 320 `Complemento` runs over the words beside it, so only its lines are looked at there. */
  for (const { width, clear } of [{ width: 320, clear: ['Vencimento'] }, { width: 390, clear: ['Complemento', 'Vencimento'] }]) {
    test(`a Label of one word is whole over a field narrower than it, three in a row, at ${width}`, async ({ page }) => {
      await openAt(page, width);
      for (const [long, next] of [['Complemento', 'Número'], ['Vencimento', 'CVV']]) {
        const heightOf = async (name: string): Promise<number> => (await boxOf(page, `label-field-${name}`)).height;
        await expect.poll(async () => (await heightOf(long)) - (await heightOf(next)), long).toBe(0);
        if (!clear.includes(long)) continue;
        // The words, not the boxes: a label's padding may lie over the gap.
        const wordsOf = (name: string): Promise<{ left: number; right: number }> =>
          page
            .getByTestId(`label-field-${name}`)
            .locator(':not([aria-hidden] *)')
            .getByText(name)
            .last()
            .evaluate((words) => {
              const range = document.createRange();
              range.selectNodeContents(words);
              const { left, right } = range.getBoundingClientRect();
              return { left, right };
            });
        expect((await wordsOf(long)).right, `${long} is clear of ${next}`).toBeLessThan((await wordsOf(next)).left);
      }
    });
  }

  test('a Label given wider insets later is as wide as one that had them from the start', async ({ page }) => {
    await openAt320(page);
    const widthOf = async (testId: string): Promise<number> => (await boxOf(page, testId)).width;
    const before = await widthOf('label-live');
    for (const wide of [true, false]) {
      await page.getByTestId('label-live-press').click();
      await expect.poll(async () => (await widthOf('label-live')) - (await widthOf(`label-fresh-${wide}`))).toBe(0);
      expect(await widthOf('label-live')).toBe(before + (wide ? 32 : 0));
    }
  });

  test('a column too short for its Form fields squashes none of them', async ({ page }) => {
    await openAt320(page);
    const height = async (testId: string): Promise<number> => (await boxOf(page, testId)).height;
    const [field, control] = [await height('form-first-field'), await height('form-control-one')];
    await expect.poll(() => height('form-short-one')).toBeGreaterThan(field - 1);
    await expect.poll(() => height('form-short-two')).toBeGreaterThan(control - 1);
  });

  test('a child of an inline Form that asks for a share of the line takes a whole one', async ({ page }) => {
    await openAt320(page);
    const [form, share, select] = [
      await boxOf(page, 'form-inline'),
      await boxOf(page, 'form-inline-share'),
      await boxOf(page, 'form-inline-select'),
    ];
    expect(share.width).toBeCloseTo(form.width, 0);
    expect(select.y).toBeGreaterThanOrEqual(share.y + share.height);
  });

  for (const parent of ['fixed', 'scroller']) {
    test(`a share asked in an inline Form never becomes a height: ${parent} parent`, async ({ page }) => {
      await openAt320(page);
      const [form, basis, flex] = [
        await boxOf(page, `form-${parent}`),
        await boxOf(page, `form-${parent}-basis`),
        await boxOf(page, `form-${parent}-flex`),
      ];
      for (const box of [basis, flex]) {
        expect(box.width).toBeCloseTo(form.width, 0);
        // The 40 of the Input each holds, not the basis of 200.
        expect(box.height).toBeCloseTo(40, 0);
      }
      expect(flex.y).toBeGreaterThanOrEqual(basis.y + basis.height);
    });
  }

  for (const width of [320, 390]) {
    test(`rows of two fields inside an inline Form fit a ${width} screen`, async ({ page }) => {
      await openAt(page, width);
      const form = await boxOf(page, 'form-rows');
      for (const row of ['bare', 'even', 'wrap']) {
        const [line, one, two] = [
          await boxOf(page, `form-row-${row}`),
          await boxOf(page, `form-${row}-one`),
          await boxOf(page, `form-${row}-two`),
        ];
        expect(line.width, row).toBeCloseTo(form.width, 0);
        expect(one.width, row).toBeGreaterThan(80);
        expect(two.width, row).toBeGreaterThan(80);
        expect(two.y, row).toBeCloseTo(one.y, 0);
        expect(one.x + one.width, row).toBeLessThanOrEqual(two.x);
        expect(two.x + two.width, row).toBeLessThanOrEqual(form.x + form.width + 1);
      }
    });
  }

  for (const width of [320, 390, 1280]) {
    test(`fields an inline Form holds through something else take a whole line at ${width}`, async ({ page }) => {
      await openAt(page, width);
      const form = await boxOf(page, 'form-held');
      const ends = [form.y];
      for (const held of ['component', 'provider', 'suspense', 'card', 'drawn']) {
        const field = await boxOf(page, `form-held-${held}`);
        // A Card pads its field; the others leave it the form's own width.
        if (held === 'card') expect(field.width, held).toBeGreaterThan(form.width - 60);
        else expect(field.width, held).toBeCloseTo(form.width, 0);
        expect(field.y, held).toBeGreaterThanOrEqual(ends.at(-1)! - 1);
        ends.push(field.y + field.height);
      }
      // Buttons with no words still share a line.
      const [search, clear] = [await boxOf(page, 'form-held-search'), await boxOf(page, 'form-held-clear')];
      expect(search.y).toBeGreaterThanOrEqual(ends.at(-1)! - 1);
      expect(clear.y).toBeCloseTo(search.y, 0);
      expect(clear.x).toBeGreaterThanOrEqual(search.x + search.width);
      const over = await boxOf(page, 'form-held-over');
      expect([over.width, over.height]).toEqual([form.width, form.height]);
    });
  }

  // What the web gives each in an inline form, measured on its web build at both widths.
  const TAKES_A_LINE = ['form-label', 'form-message', 'form-field', 'form-control', 'heading', 'paragraph', 'alert', 'text-align', 'text-truncate', 'text-lines', 'confirm-full'];
  const SHARES = ['text', 'visually-hidden', 'confirm-action', 'dropdown-menu'];
  const DRAWS_NOTHING = ['dialog', 'usable-modal', 'stacked-modal', 'top-layer', 'fixed-layer', 'portal'];

  /** The buttons before and after a kind, and the width it is drawn at beside that of its form. */
  async function lineOf(page: Page, kind: string): Promise<{ broken: boolean; width: number; form: number }> {
    const [form, before, after] = [
      await boxOf(page, `kind-${kind}`),
      await boxOf(page, `kind-${kind}-before`),
      await boxOf(page, `kind-${kind}-after`),
    ];
    const width = await page.getByTestId(`kind-${kind}`).evaluate((el) => {
      // The form, the row it lays its children in, the line the kind was given, and the kind.
      const line = el.firstElementChild?.children[1];
      return (line?.firstElementChild ?? line)?.getBoundingClientRect().width ?? 0;
    });
    return { broken: after.y >= before.y + before.height, width, form: form.width };
  }

  async function openKinds(page: Page, width: number, open?: string): Promise<void> {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(`/?view=form-kinds${open ? `&open=${open}` : ''}`);
    await expect(page.getByTestId('kind-late-toggle')).toBeAttached();
  }

  for (const width of [320, 390]) {
    test(`an inline Form gives each kind of child the line the web gives it at ${width}`, async ({ page }) => {
      await openKinds(page, width);
      for (const kind of TAKES_A_LINE) {
        const line = await lineOf(page, kind);
        expect(line.broken, kind).toBe(true);
        expect(line.width, kind).toBeCloseTo(line.form, 0);
      }
      for (const kind of [...SHARES, ...DRAWS_NOTHING, 'inline-confirm']) expect((await lineOf(page, kind)).broken, kind).toBe(false);
    });

    test(`an overlay opened in an inline Form moves nothing in it at ${width}`, async ({ page }) => {
      for (const kind of DRAWS_NOTHING) {
        await openKinds(page, width, kind);
        await expect(page.getByText('Aberto'), kind).toBeVisible();
        expect((await lineOf(page, kind)).broken, kind).toBe(false);
      }
      for (const [kind, words] of [['confirm-action', 'Remover o item?'], ['dropdown-menu', 'Transferir']] as const) {
        await openKinds(page, width);
        await page.getByTestId(`kind-${kind}-trigger`).click();
        await expect(page.getByText(words)).toBeVisible();
        expect((await lineOf(page, kind)).broken, kind).toBe(false);
      }
      await openKinds(page, width, 'inline-confirm');
      const confirm = await lineOf(page, 'inline-confirm');
      expect(confirm.broken).toBe(true);
      expect(confirm.width).toBeCloseTo(confirm.form, 0);
    });

    test(`a caller's component takes a line of an inline Form only while it draws something at ${width}`, async ({ page }) => {
      await openKinds(page, width);
      const broken = async (): Promise<boolean> => (await lineOf(page, 'late')).broken;
      const closed = (await boxOf(page, 'kind-late')).height;
      await expect.poll(broken).toBe(false);
      for (let turn = 0; turn < 2; turn += 1) {
        await page.getByTestId('kind-late-toggle').click();
        await expect.poll(broken).toBe(true);
        const line = await lineOf(page, 'late');
        expect(line.width).toBeCloseTo(line.form, 0);
        await page.getByTestId('kind-late-toggle').click();
        await expect.poll(broken).toBe(false);
        expect((await boxOf(page, 'kind-late')).height).toBeCloseTo(closed, 0);
      }
    });
  }

  test('Input insets its value by the same total the web pads it', async ({ page }) => {
    await openGallery(page);
    // The web draws the outline on a sibling fieldset, so MUI's padding is the
    // whole inset. React Native has one box, so the border eats into it and the
    // padding gives that width back — border + padding is the web's number.
    const inset = async (testId: string): Promise<number> =>
      page.getByTestId(testId).evaluate((el) => {
        const own = Number.parseFloat(getComputedStyle(el).paddingTop);
        const field = el.parentElement;
        const edge = field ? Number.parseFloat(getComputedStyle(field).borderTopWidth) : 0;
        return own + edge;
      });
    // Each size centres the 23px line in the theme's field height for it:
    // (32 | 40 | 48 | 56 − 23) / 2.
    expect(await inset('input-size-xs')).toBe(4.5);
    expect(await inset('input-size-md')).toBe(8.5);
    expect(await inset('input-size-lg')).toBe(12.5);
    expect(await inset('input-size-xl')).toBe(16.5);
    // And the padding alone is that inset less the resting 1px outline.
    expect(await px(page.getByTestId('input-size-xs'), 'padding-top')).toBe(3.5);
  });

  test('Select opens, picks, and reports through event.target.value', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('select-uf-value')).toHaveText('Escolhido: ');
    await page.getByTestId('select-uf-select').click();
    const option = page.getByTestId('select-uf-option-rj');
    await expect(option).toBeVisible();
    expect(await px(option, 'min-height')).toBe(48);
    await option.click();
    await expect(page.getByTestId('select-uf-value')).toHaveText('Escolhido: rj');
    await expect(page.getByTestId('select-uf-select')).toContainText('Rio de Janeiro');
  });

  test('Select refuses a disabled option and a disabled field', async ({ page }) => {
    await openGallery(page);
    await page.getByTestId('select-uf-select').click();
    const disabled = page.getByTestId('select-uf-option-mg');
    await expect(disabled).toHaveAttribute('aria-disabled', 'true');
    await disabled.click({ force: true });
    await expect(page.getByTestId('select-uf-value')).not.toHaveText('Escolhido: mg');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('select-disabled-select')).toHaveAttribute('aria-disabled', 'true');
  });

  test('MenuSelect is the same menu from its own entry, named by its aria-label', async ({ page }) => {
    await openGallery(page);
    const trigger = page.getByRole('combobox', { name: 'Estado da entrega' });
    await trigger.click();
    await page.getByTestId('menu-select-uf-option-rj').click();
    await expect(trigger).toContainText('Rio de Janeiro');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('NativeSelect opens the native list under its own entry, from an empty value', async ({ page }) => {
    await openGallery(page);
    const trigger = page.getByRole('combobox', { name: 'Filtrar por estado' });
    await expect(trigger).toContainText('Todos os estados');
    await trigger.click();
    await page.getByTestId('native-select-uf-option-rj').click();
    await expect(trigger).toContainText('Rio de Janeiro');
  });

  test('PickerSheet rises from the bottom, finds with no accent, and reports the pick', async ({ page }) => {
    await openGallery(page);
    await page.getByTestId('picker-sheet-open').click();
    const sheet = page.getByRole('dialog', { name: 'Categoria' });
    await expect(sheet).toBeVisible();
    // 420px is under the 480px breakpoint: the full width, on the window's lower edge.
    await expect
      .poll(async () => {
        const box = await page.getByTestId('picker-sheet').boundingBox();
        return box && { x: box.x, width: box.width, bottom: Math.round(box.y + box.height) };
      })
      .toEqual({ x: 0, width: 420, bottom: 900 });
    await page.getByRole('combobox', { name: 'Buscar categoria' }).fill('acai');
    await expect(sheet.getByRole('option')).toHaveCount(1);
    await page.getByTestId('picker-sheet-item-acai').click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId('picker-sheet-value')).toHaveText('Escolhida: acai');
  });

  test('Switch draws each size’s track and toggles through onChange(event, checked)', async ({ page }) => {
    await openGallery(page);
    // The pressable IS the track: its box is the geometry table's width and height.
    for (const [size, metrics] of Object.entries(SWITCH_SIZES)) {
      const track = page.getByTestId(`switch-size-${size}`);
      const box = await track.boundingBox();
      expect(box?.width, size).toBe(metrics.width);
      expect(box?.height, size).toBe(metrics.height);
    }
    await expect(page.getByTestId('switch-basic-value')).toHaveText('Ligado: não');
    await page.getByTestId('switch-basic').click();
    await expect(page.getByTestId('switch-basic-value')).toHaveText('Ligado: sim');
    await expect(page.getByTestId('switch-basic')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('switch-disabled')).toHaveAttribute('aria-disabled', 'true');
  });

  test('Checkbox ticks, goes indeterminate, and keeps MUI’s 9px hit padding', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('checkbox-basic-value')).toHaveText('Aceito: não');
    await page.getByTestId('checkbox-basic').click();
    await expect(page.getByTestId('checkbox-basic-value')).toHaveText('Aceito: sim');
    await expect(page.getByTestId('checkbox-basic')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('checkbox-indeterminate')).toHaveAttribute('aria-checked', 'mixed');
    expect(await px(page.getByTestId('checkbox-basic'), 'padding-top')).toBe(9);
    await expect(page.getByTestId('checkbox-error-helper')).toHaveText('Obrigatório');
    await expect(page.getByTestId('checkbox-disabled')).toHaveAttribute('aria-disabled', 'true');
  });

  test('Slider draws each size’s track, and a thumb a finger can hit', async ({ page }) => {
    await openGallery(page);
    for (const [size, height] of Object.entries(SLIDER_RAILS)) {
      expect(await px(page.getByTestId(`slider-size-${size}-track`), 'height'), size).toBe(height);
      const thumb = await page.getByTestId(`slider-size-${size}-thumb`).boundingBox();
      expect(thumb?.width, size).toBe(44);
      expect(thumb?.height, size).toBe(44);
    }
  });

  test('Slider follows a drag, a tap and a key through onChange(event, value)', async ({ page }) => {
    await openGallery(page);
    const thumb = page.getByTestId('slider-basic-thumb');
    const rail = page.getByTestId('slider-basic-slider');
    await expect(thumb).toHaveAttribute('aria-valuenow', '50');
    await dragBy(page, thumb, 0.25, rail);
    await expect(thumb).toHaveAttribute('aria-valuenow', '75');
    await expect(page.getByTestId('slider-basic-value-label')).toHaveText('75%');
    const width = (await rail.boundingBox())?.width ?? 0;
    await rail.click({ position: { x: width * 0.1, y: 22 } });
    await expect(thumb).toHaveAttribute('aria-valuenow', '10');
    await thumb.press('ArrowRight');
    await expect(thumb).toHaveAttribute('aria-valuenow', '11');
  });

  test('Slider moves one end of a range, and nothing while disabled', async ({ page }) => {
    await openGallery(page);
    const lowest = page.getByRole('slider', { name: 'Preço mínimo' });
    await dragBy(page, lowest, 0.2, page.getByTestId('slider-range-slider'));
    await expect(page.getByTestId('slider-range-text')).toHaveText('Faixa: 40 a 80');
    const disabled = page.getByTestId('slider-disabled-thumb');
    await dragBy(page, disabled, 0.2, page.getByTestId('slider-disabled-slider'));
    await expect(disabled).toHaveAttribute('aria-valuenow', '30');
    await expect(disabled).toHaveAttribute('aria-disabled', 'true');
  });

  test('a disabled control never fires its handler', async ({ page }) => {
    await openGallery(page);
    const counter = page.getByTestId('button-counter-value');
    const before = await counter.textContent();
    await page.getByTestId('switch-disabled').click({ force: true });
    await expect(counter).toHaveText(before ?? '');
  });
});
