// @vitest-environment jsdom
/**
 * The two layout options a host form picks (FUT-7554): `labelPlacement="above"`
 * draws the label over the box, pointing at the input, with no notch in the
 * box; `statusReserveLines` sets how many lines the status slot holds while
 * idle, and a longer line still grows it. With neither, the field is drawn as
 * before (the rest of the suites pin that).
 *
 * jsdom lays nothing out, so the heights are read from what holds them: the
 * blank lines kept while idle, and the grid cell the shown line shares with
 * them (a line in the same cell grows the cell, never overflows it).
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LookupResult } from '../../core/types';
import { postalCodeTestIds } from '../postal-code-field';
import { requiredBlockTestIds } from '../required-block';
import { EMPTY, Form, PREFIX, WORDS, fromAnswers, type } from './harness';
import { DOOR, STAFF, STEP, StaffForm, found, settle } from './staff-harness';

/** The field's test ids, read fresh in each test. */
const ids = (): ReturnType<typeof postalCodeTestIds> => postalCodeTestIds(PREFIX);
const input = (): HTMLInputElement => screen.getByTestId(ids().input) as HTMLInputElement;
const NOT_FOUND = async (): Promise<LookupResult> => ({ status: 'notFound' });
const FAILED = async (): Promise<LookupResult> => ({ status: 'failed', reason: 'network' });

/** The labels drawn for the input: every `<label>` pointing at its id. */
function labelsOf(element: HTMLInputElement): HTMLLabelElement[] {
  return [...element.ownerDocument.querySelectorAll('label')].filter((label) => label.htmlFor === element.id);
}

/** The text in the box's outline notch: empty when the box has no label in it. */
function notchText(element: HTMLInputElement): string {
  const legend = element.parentElement?.querySelector('legend');
  return (legend?.textContent ?? '').replace(/\u200b/g, '');
}

/** How many lines a held blank message is: its line breaks plus one. */
function heldLines(room: HTMLElement): number {
  expect(room.getAttribute('aria-hidden')).toBe('true');
  expect((room.textContent ?? '').trim()).toBe('');
  return room.querySelectorAll('br').length + 1;
}

describe('labelPlacement', () => {
  it('draws the label inside the box, in its notch, by default', () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} />);

    expect(notchText(input())).toBe(WORDS.label);
    expect(screen.getByLabelText(WORDS.label)).toBe(input());
  });

  it('with "above", draws the label over the box, pointing at the input, and the box has no notch', () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} labelPlacement="above" />);
    const labels = labelsOf(input());

    expect(labels).toHaveLength(1);
    const [label] = labels as [HTMLLabelElement];
    expect(label.htmlFor).toBe(input().id);
    expect(label.textContent).toBe(WORDS.label);
    expect(screen.getByLabelText(WORDS.label)).toBe(input());
    // Above: the label comes before the box, outside it.
    expect(label.compareDocumentPosition(input()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(label.contains(input())).toBe(false);
    expect(notchText(input())).toBe('');
  });

  it("points the label above at the host's name when the id follows it", () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} labelPlacement="above" name="third-party-a" />);

    expect(input().id).toBe(`${PREFIX}-third-party-a`);
    expect(labelsOf(input()).map((label) => label.textContent)).toEqual([WORDS.label]);
  });

  it("colours the label above as an error while the host's error shows", () => {
    const { rerender } = render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} labelPlacement="above" />);
    const calm = getComputedStyle(labelsOf(input())[0] as HTMLLabelElement).color;

    rerender(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} labelPlacement="above" error="Type the postal code" />);
    const marked = getComputedStyle(labelsOf(input())[0] as HTMLLabelElement).color;

    expect(marked).toBe(getComputedStyle(screen.getByTestId(ids().message)).color);
    expect(marked).not.toBe(calm);
  });

  it('draws the required label above on a required staff field', () => {
    render(<StaffForm initial={DOOR} search={vi.fn(async () => found([]))} layout={{ labelPlacement: 'above' }} />);

    expect(labelsOf(input()).map((label) => label.textContent)).toEqual([STAFF.requiredLabel]);
    expect(notchText(input())).toBe('');
  });
});

describe('statusReserveLines on the shopper field', () => {
  it('holds one blank line while idle by default', () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} />);

    expect(heldLines(screen.getByTestId(`${ids().status}-room`))).toBe(1);
  });

  it('holds the lines it is given while idle, and none with 0', () => {
    const { unmount } = render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} statusReserveLines={2} />);
    expect(heldLines(screen.getByTestId(`${ids().status}-room`))).toBe(2);
    unmount();

    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} statusReserveLines={0} />);
    expect(screen.queryAllByTestId(`${ids().status}-room`)).toHaveLength(0);
  });

  it.each([1, 2])('with %i, keeps the room under a shown notFound line, in the same grid cell', async (lines) => {
    render(<Form initial={EMPTY} lookup={vi.fn(NOT_FOUND)} statusReserveLines={lines} />);
    expect(heldLines(screen.getByTestId(`${ids().status}-room`))).toBe(lines);

    type('postal-code', '99999999');

    await waitFor(() => expect(screen.getByTestId(ids().line('notFound')).textContent).toBe(WORDS.notFound));
    const room = screen.getByTestId(`${ids().status}-room`);
    expect(heldLines(room)).toBe(lines);
    // One grid cell for both: the slot is max(room, line), so a shorter line keeps it and a longer one grows it.
    const live = screen.getByTestId(ids().status);
    expect(live.contains(screen.getByTestId(ids().line('notFound')))).toBe(true);
    expect(live.style.gridArea).not.toBe('');
    expect(live.style.gridArea).toBe(room.style.gridArea);
    expect(room.parentElement).toBe(live.parentElement);
    expect(room.parentElement?.style.display).toBe('grid');
  });

  it("holds no room while the host shows its own error, as the unset default does", () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} statusReserveLines={2} error="Required" />);

    expect(screen.getByTestId(`${PREFIX}-postal-code-message`).textContent).toBe('Required');
    expect(screen.queryAllByTestId(`${ids().status}-room`)).toHaveLength(0);
    expect(screen.getByTestId(ids().status).textContent).toBe('');
  });

  it('refuses a count that is not a whole number of 0 or more', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} statusReserveLines={1.5} />)).toThrow(/statusReserveLines/);
    expect(() => render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} statusReserveLines={-1} />)).toThrow(/statusReserveLines/);
  });
});

describe('statusReserveLines on a staff field', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** The ONE slot under the code. */
  const slot = (): HTMLElement => screen.getByTestId(ids().status);
  /** The see-through cells of the slot. */
  const ghosts = (): HTMLElement[] =>
    [...slot().children].filter((cell): cell is HTMLElement => cell.getAttribute('aria-hidden') === 'true');
  /** The shown cell of the slot, if any. */
  const shownCell = (): HTMLElement | undefined =>
    [...slot().children].find((cell): cell is HTMLElement => cell.getAttribute('aria-hidden') !== 'true');

  it('holds the tallest line it can show by default (every line, see-through)', () => {
    render(<StaffForm initial={DOOR} search={vi.fn(async () => found([]))} />);

    expect(ghosts().length).toBeGreaterThan(1);
    expect(screen.queryAllByTestId(`${ids().status}-room`)).toHaveLength(0);
  });

  it('with 1, holds one blank line in place of the tallest, and the shown line shares its cell', () => {
    render(<StaffForm initial={DOOR} search={vi.fn(async () => found([]))} layout={{ statusReserveLines: 1 }} />);
    const [help, room, ...rest] = ghosts();

    expect(rest).toEqual([]);
    // A required field asks for its code: its help line's height is held too, as it may wrap past the count.
    expect(help?.textContent).toBe(STAFF.help);
    expect(room?.dataset.testid).toBe(`${ids().status}-room`);
    expect(heldLines(room as HTMLElement)).toBe(1);
    const shown = shownCell();
    expect(shown?.textContent).toBe(screen.getByTestId(requiredBlockTestIds(PREFIX).line).textContent);
    // One grid cell for both: a line longer than the room grows the cell.
    expect(getComputedStyle(shown as HTMLElement).gridArea).toBe(getComputedStyle(room as HTMLElement).gridArea);
    expect(getComputedStyle(slot()).height).toBe('');
    expect(getComputedStyle(slot()).overflow).toBe('');
  });

  it.each([
    ['notFound', NOT_FOUND],
    ['failed', FAILED],
  ] as const)('with 1 and the on-request step, an idle slot holds one line and a %s line grows it', async (status, lookup) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    render(
      <StaffForm
        initial={{ ...DOOR, postalCode: '' }}
        search={vi.fn(async () => found([]))}
        streetSearch="onRequest"
        words={{ ...STAFF, ...STEP }}
        lookup={lookup}
        required={false}
        layout={{ statusReserveLines: 1, labelPlacement: 'above' }}
      />,
    );
    expect(ghosts()).toHaveLength(1);
    expect(heldLines(ghosts()[0] as HTMLElement)).toBe(1);
    expect(shownCell()).toBeUndefined();

    type('postal-code', '99999-999');
    await act(async () => {
      vi.advanceTimersByTime(10);
    });
    await settle();

    expect(ghosts()).toHaveLength(1);
    const shown = shownCell() as HTMLElement;
    expect(shown.textContent).toBe(WORDS[status]);
    expect(getComputedStyle(shown).gridArea).toBe(getComputedStyle(ghosts()[0] as HTMLElement).gridArea);
    expect(labelsOf(input()).map((label) => label.textContent)).toEqual([WORDS.label]);
  });

  it('with 0, a field that asks for its code holds its help line and no room', () => {
    render(<StaffForm initial={{ ...DOOR, postalCode: '' }} search={vi.fn(async () => found([]))} layout={{ statusReserveLines: 0 }} />);

    expect(ghosts().map((cell) => cell.textContent)).toEqual([STAFF.help]);
    expect(screen.queryAllByTestId(`${ids().status}-room`)).toHaveLength(0);
  });

  /** The cells held see-through: a line's text, or the room's test id. */
  const held = (): (string | undefined)[] => ghosts().map((cell) => cell.dataset.testid ?? cell.textContent ?? undefined);

  it('with 1, holds the help line and the room while "no postal code" is ticked, and after it is unticked', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    render(<StaffForm initial={{ ...DOOR, postalCode: '' }} search={vi.fn(async () => found([]))} layout={{ statusReserveLines: 1 }} />);
    await settle();
    const box = (): HTMLElement =>
      screen.getByTestId(requiredBlockTestIds(PREFIX).noPostalCode).querySelector('input') ?? screen.getByTestId(requiredBlockTestIds(PREFIX).noPostalCode);
    const idle = [STAFF.help, `${ids().status}-room`];
    expect(held()).toEqual(idle);

    fireEvent.click(box());
    await settle();
    expect((box() as HTMLInputElement).checked).toBe(true);
    expect(held()).toEqual(idle);
    fireEvent.click(box());
    await settle();
    expect(held()).toEqual(idle);
  });

  it('with 1, holds the help line and the room while the host shows its own error', () => {
    render(
      <StaffForm
        initial={{ ...DOOR, postalCode: '' }}
        search={vi.fn(async () => found([]))}
        error="Type the postal code."
        layout={{ statusReserveLines: 1 }}
      />,
    );

    expect(held()).toEqual([STAFF.help, `${ids().status}-room`]);
    // The slot is silent under the host's error, yet keeps the height it had idle: no jump when the error clears.
    expect(shownCell()).toBeUndefined();
  });

  it.each([
    ['loading', new Promise<LookupResult>(() => undefined)],
    ['found', Promise.resolve<LookupResult>({ status: 'found', address: { postalCode: '99999999', street: 'Rua Sete', neighborhood: 'Jardim Novo', city: 'São Paulo', state: 'SP' } })],
  ] as const)('with 1, a help line taller than the room still holds the slot once %s', async (_step, answer) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    render(
      <StaffForm
        initial={{ ...DOOR, postalCode: '' }}
        search={vi.fn(async () => found([]))}
        lookup={() => answer}
        layout={{ statusReserveLines: 1, labelPlacement: 'above' }}
      />,
    );
    const cells = (): (string | undefined)[] => ghosts().map((cell) => cell.dataset.testid ?? cell.textContent ?? undefined);
    const held = [STAFF.help, `${ids().status}-room`];
    expect(cells()).toEqual(held);
    expect(shownCell()?.textContent).toBe(STAFF.help);

    type('postal-code', '99999-999');
    await act(async () => {
      vi.advanceTimersByTime(10);
    });
    await settle();

    // The help ghost stays in the shared cell, so the slot never drops to the one-line room.
    expect(cells()).toEqual(held);
    expect(shownCell()?.textContent).not.toBe(STAFF.help);
    expect(getComputedStyle(ghosts()[0] as HTMLElement).gridArea).toBe(getComputedStyle(ghosts()[1] as HTMLElement).gridArea);
  });
});
