import { expect, userEvent, waitFor, within } from 'storybook/test';

import type { MultiSelectOption } from './MultiSelectDropdown.base';

/** The options of the stories of a pill that names its selection. */
export const SITUACOES: MultiSelectOption[] = [
  { value: 'espera', label: 'Aguardando pagamento' },
  { value: 'preparo', label: 'Em preparo na cozinha' },
  { value: 'entrega', label: 'Saiu para entrega' },
];

/** The pill's copy. */
export const PILL_COPY = {
  allLabel: 'Todas',
  clearText: 'Limpar',
  clearLabel: 'Limpar filtro',
  extraOptionsHeading: 'Opções',
  searchPlaceholder: 'Buscar…',
  noResultsLabel: 'Nenhum resultado',
};

/** The selection after one toggle, as a screen holds it. */
export function toggled(now: ReadonlySet<string>, value: string, checked: boolean): ReadonlySet<string> {
  const next = new Set(now);
  if (checked) next.add(value);
  else next.delete(value);
  return next;
}

/** The three windows the toolbar is checked at. */
export const PHONE = { realWindow: { width: 390, height: 844 } };
export const TABLET = { realWindow: { width: 768, height: 1024 } };
export const DESKTOP = { realWindow: { width: 1280, height: 800 } };

const page = (canvasElement: HTMLElement): ReturnType<typeof within> => within(canvasElement.ownerDocument.body);

const middle = (box: DOMRect): number => box.top + box.height / 2;

/** Presses whatever the browser has at a point of the window, as a finger does. */
async function pressAt(x: number, y: number): Promise<void> {
  const under = document.elementFromPoint(x, y);
  if (!(under instanceof HTMLElement)) throw new Error(`nothing at ${x}, ${y}`);
  await userEvent.click(under);
}

/**
 * Opens the pill `id` and presses two rows, one below the other, at the places
 * they had when the menu opened: just inside the menu's left edge, the end
 * a menu that follows a growing pill takes away. The pill says each pick at
 * once, and draws them when the menu closes, which this does last.
 */
export async function pickTwoWithoutAiming(canvasElement: HTMLElement, id: string): Promise<void> {
  const body = page(canvasElement);
  const pill = body.getByTestId(id);
  const drawnBefore = pill.textContent;
  const [first, second] = SITUACOES;
  const row = (option: MultiSelectOption | undefined): HTMLElement => body.getByText(option?.label ?? '');
  await userEvent.click(pill);
  await waitFor(() => expect(row(first).getBoundingClientRect().left).toBeGreaterThan(0));
  await settled(row(first));
  const start = row(first).getBoundingClientRect();
  const edge = row(first).closest('[role="menuitemcheckbox"], [role="menuitem"], [role="checkbox"]');
  if (edge === null) throw new Error('the option is not in a row');
  const x = edge.getBoundingClientRect().left + 4;
  const under = middle(row(second).getBoundingClientRect());
  await pressAt(x, middle(start));
  await waitFor(() => expect(pill).toHaveAccessibleName(expect.stringContaining(first?.label ?? '')));
  await settled(pill);
  await pressAt(x, under);
  await waitFor(() => expect(pill).toHaveAccessibleName(expect.stringContaining(second?.label ?? '')));
  await expect(pill.textContent).toBe(drawnBefore);
  await expect(Math.round(row(first).getBoundingClientRect().left)).toBe(Math.round(start.left));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(body.queryByText('Limpar')).toBeNull());
  await expect(pill).toHaveTextContent(`${first?.label}, ${second?.label}`);
}

/** Waits until an element has kept its place for a few frames: a menu grows into view as it opens. */
export async function settled(element: HTMLElement): Promise<void> {
  let last = '';
  let same = 0;
  await waitFor(
    () => {
      const { left, top, width } = element.getBoundingClientRect();
      const now = `${left} ${top} ${width}`;
      same = now === last ? same + 1 : 0;
      last = now;
      if (same < 3) throw new Error(`still moving: ${now}`);
    },
    { interval: 60, timeout: 4000 },
  );
}
