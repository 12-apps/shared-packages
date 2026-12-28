import { expect, userEvent, within } from 'storybook/test';

/** The design system's touch target, in px. */
const TOUCH_TARGET = 40;
/** The card's border, and the half pixel its rows are tapped at, in px. */
const EDGE = 2;
/** What a card with no hint has under the field: its padding, its border and the underline, in px. */
const UNDER_THE_FIELD = 16;

interface AmountTargetScene {
  /** The panel's width, in px, for the failure message. */
  width: number;
  /** How far the remove control answers past its own edge, in px. */
  removeReach: number;
}

/** What a finger at that point of the screen lands on. */
const under = (x: number, y: number): Element => document.elementFromPoint(x, y) ?? document.body;

/** Taps one point of the card, with the focus elsewhere first; true when the cursor lands in the field. */
async function focuses(field: HTMLElement, x: number, y: number): Promise<boolean> {
  field.blur();
  await userEvent.click(under(x, y));
  return document.activeElement === field;
}

/** Every row of the card, tapped in the amount's middle: the first and the last that put the cursor in it. */
async function tapRows(card: HTMLElement, field: HTMLElement): Promise<{ first: number; last: number; height: number }> {
  const box = card.getBoundingClientRect();
  const amount = field.getBoundingClientRect();
  const x = amount.left + amount.width / 2;
  const rows: number[] = [];
  for (let y = Math.ceil(box.top) + 0.5; y < box.bottom; y += 1) {
    if (await focuses(field, x, y)) rows.push(y);
  }
  return { first: rows[0] ?? 0, last: rows.at(-1) ?? 0, height: rows.length };
}

type Find = (part: string) => Promise<HTMLElement>;

/** One picked card: its target is high enough, whole, clear of the remove control, and answers at both edges. */
async function takesAFingertip(at: Find, tender: string, { width, removeReach }: AmountTargetScene): Promise<void> {
  const card = await at(`picked-${tender}`);
  const field = await at(`picked-${tender}-amount`);
  const remove = (await at(`picked-${tender}-remove`)).getBoundingClientRect();
  const rows = await tapRows(card, field);
  const what = `${tender} on a ${width}px panel: the amount takes a tap on ${rows.height}px`;
  await expect(rows.height, `${what}, short of ${TOUCH_TARGET}`).toBeGreaterThanOrEqual(TOUCH_TARGET);
  await expect(rows.last - rows.first + 1, `${what}, with a gap inside`).toBe(rows.height);
  await expect(card.getBoundingClientRect().bottom - rows.last, `${what}, and none at the card's foot`).toBeLessThanOrEqual(EDGE);
  await expect(rows.first, `${what}, from inside the remove control's reach`).toBeGreaterThanOrEqual(remove.bottom + removeReach);

  const amount = field.getBoundingClientRect();
  for (const x of [amount.left + 1, amount.right - 1]) {
    await expect(await focuses(field, x, rows.first), `${what}: its top edge at ${x}px`).toBe(true);
    await expect(await focuses(field, x, rows.last), `${what}: its bottom edge at ${x}px`).toBe(true);
  }
}

/**
 * The amount of a picked tender takes a fingertip (FUT-8886): first one card
 * alone in its row with a typed amount, the shortest there is; then beside a
 * second one sharing the rest, hint and all. Each is tapped for real, row by
 * row, and the remove control still removes.
 */
export async function playAmountTarget(canvasElement: HTMLElement, scene: AmountTargetScene): Promise<void> {
  const canvas = within(canvasElement);
  const at: Find = (part) => canvas.findByTestId(`tender-split-${part}`);
  await userEvent.click(await at('option-CASH'));
  const typed = await at('picked-CASH-amount');
  await userEvent.clear(typed);
  await userEvent.type(typed, '200');
  await takesAFingertip(at, 'CASH', scene);
  const foot = (await at('picked-CASH')).getBoundingClientRect().bottom - typed.getBoundingClientRect().bottom;
  await expect(foot, `the card grew: ${foot}px under the amount on a ${scene.width}px panel`).toBeLessThanOrEqual(UNDER_THE_FIELD);

  await userEvent.click(await at('option-CREDIT'));
  await takesAFingertip(at, 'CASH', scene);
  await takesAFingertip(at, 'CREDIT', scene);

  const remove = (await at('picked-CASH-remove')).getBoundingClientRect();
  await userEvent.click(under(remove.left + remove.width / 2, remove.bottom - 1));
  await at('option-CASH');
  await expect(canvas.queryByTestId('tender-split-picked-CASH')).toBeNull();
}
