import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ChoiceRow } from './ChoiceRow.native';
import { decide } from './decide.native';
import { Button } from '../../form/Button/Button.native';
import { Box } from '../Box/Box.native';
import { RowButton } from '../RowButton/RowButton.native';

/**
 * `onLayout` is supplied, as in the Columns test: react-native-web reads it
 * from one ResizeObserver and the element's offset box. An option's one-line
 * width is what its hidden copy reports.
 */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 40 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const row = () => screen.getByTestId('row');
/** Drawn: no longer held transparent for its first layout. */
const drawn = () => window.getComputedStyle(row()).opacity === '1';
const slotOf = (id: string) => screen.getByTestId(id).parentElement as HTMLElement;
/** The view an option is copied in, beside the option: hidden from readers. */
const clipOf = (id: string) => slotOf(id).querySelector<HTMLElement>(':scope > [aria-hidden="true"]');
const copyOf = (id: string) => clipOf(id)?.firstElementChild?.firstElementChild as HTMLElement;

/** The row laid out at `room`, then both copies at their one-line widths. */
async function measured(room: number, a: number, b: number): Promise<void> {
  layOut(row(), room);
  await waitFor(() => expect(clipOf('b')).not.toBeNull());
  layOut(copyOf('a'), a);
  layOut(copyOf('b'), b);
  await waitFor(() => expect(drawn()).toBe(true));
}

const two = (second = 'Depois', props: object = {}) => (
  <ChoiceRow dataTestId="row" label="Quando?" {...props}>
    <Button dataTestId="a">Agora</Button>
    <Button dataTestId="b">{second}</Button>
  </ChoiceRow>
);

const labelOf = (id: string, text: string) => within(screen.getByTestId(id)).getByText(text);
const oneLine = { whiteSpace: 'nowrap', textOverflow: 'ellipsis' };

describe('ChoiceRow (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('holds two side by side and transparent until it is laid out, both in the tree once', () => {
    render(two());
    expect(row()).toHaveStyle({ flexDirection: 'row', opacity: '0', width: '100%' });
    expect(screen.getAllByText('Agora')).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'Quando?' })).toBe(row());
  });

  it('puts two that fit in equal columns the buttons fill, a label on one line', async () => {
    render(two());
    await measured(400, 100, 195);
    expect(row()).toHaveStyle({ flexDirection: 'row', columnGap: '8px' });
    expect(slotOf('a')).toHaveStyle({ flexGrow: '1', flexBasis: '0px' });
    expect(slotOf('b')).toHaveStyle({ flexGrow: '1', flexBasis: '0px' });
    expect(screen.getByTestId('a')).toHaveStyle({ alignSelf: 'stretch', flexGrow: '1' });
    expect(labelOf('b', 'Depois')).toHaveStyle(oneLine);
  });

  it('stacks both when the widest does not fit half of the row, their labels free to wrap', async () => {
    render(two());
    await measured(400, 100, 197);
    expect(row()).toHaveStyle({ flexDirection: 'column', rowGap: '8px' });
    expect(labelOf('b', 'Depois')).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(labelOf('b', 'Depois')).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
  });

  it('stacks a pair whose reported widths fit by less than their rounding', async () => {
    // The widest is 142.44px, which react-native-web reports as 142: 0.88px too many, though 142 twice and 8 are 292.
    render(two());
    await measured(292, 137, 142);
    expect(row()).toHaveStyle({ flexDirection: 'column' });
  });

  describe('decide', () => {
    it('waits for the row and for both options, and gives two it cannot measure the columns', () => {
      expect(decide(null, [100, 100], 8)).toBeNull();
      expect(decide(400, [100, null], 8)).toBeNull();
      expect(decide(400, [], 8)).toBe('columns');
    });

    it('stacks at the last width that rounding can hide, and not one past it', () => {
      expect(decide(209.5, [40, 100], 8)).toBe('columns');
      expect(decide(209.49, [40, 100], 8)).toBe('stacked');
      expect(decide(210, [100, 40], 8)).toBe('columns');
      expect(decide(209, [100, 40], 8)).toBe('stacked');
    });

    it.each([
      ['whole px', Math.round],
      ['a third of a px', (px: number) => Math.round(px * 3) / 3],
      ['fractions', (px: number) => px],
    ])('never cuts a label, nor stacks a pair with 3px to spare, when reports are in %s', (_name, report) => {
      const wrong: string[] = [];
      for (let option = 100; option < 101; option += 1 / 16) {
        for (let room = 204; room < 214; room += 1 / 16) {
          const spare = room - option * 2 - 8;
          const answer = decide(report(room), [report(option), 40], 8);
          if ((answer === 'columns' && spare < 0) || (answer === 'stacked' && spare >= 3)) wrong.push(`${option} twice in ${room}: ${answer}`);
        }
      }
      expect(wrong).toEqual([]);
    });
  });

  it('follows a resized row and a changed label, though no frame of the option changed', async () => {
    const { rerender } = render(two());
    await measured(400, 100, 150);
    expect(row()).toHaveStyle({ flexDirection: 'row' });
    const before = screen.getByTestId('b');

    rerender(two('Depois, no balcão'));
    layOut(copyOf('b'), 260);
    await waitFor(() => expect(row()).toHaveStyle({ flexDirection: 'column' }));
    expect(drawn()).toBe(true);

    layOut(row(), 600);
    await waitFor(() => expect(row()).toHaveStyle({ flexDirection: 'row' }));
    expect(screen.getByTestId('b')).toBe(before);
  });

  it('measures a stacked option on one line still, so a wider row can put it back', async () => {
    render(two());
    await measured(400, 100, 300);
    expect(labelOf('b', 'Depois')).not.toHaveStyle({ whiteSpace: 'nowrap' });
    expect(within(copyOf('b')).getByText('Depois')).toHaveStyle(oneLine);
  });

  it('forgets the width of an option that gave way to one it cannot measure', async () => {
    const pair = (second: React.ReactElement) => (
      <ChoiceRow dataTestId="row">
        <Button dataTestId="a">Agora</Button>
        {second}
      </ChoiceRow>
    );
    const { rerender } = render(pair(<Button dataTestId="b">Depois, no balcão</Button>));
    await measured(400, 100, 300);
    expect(row()).toHaveStyle({ flexDirection: 'column' });
    rerender(pair(<i>Depois</i>));
    await waitFor(() => expect(row()).toHaveStyle({ flexDirection: 'row' }));
    expect(drawn()).toBe(true);
  });

  it('copies an option with no test id, id, handler or focus, unseen by a reader', async () => {
    const onClick = vi.fn();
    render(
      <ChoiceRow dataTestId="row">
        <Button dataTestId="a" icon={<i data-testid="glyph" id="glyph" />} onClick={onClick}>
          Agora
        </Button>
        <RowButton aria-label="Depois" dataTestId="b" onClick={onClick}>
          <span data-testid="inside" onClick={onClick}>Depois</span>
        </RowButton>
      </ChoiceRow>,
    );
    await measured(400, 100, 100);
    for (const id of ['a', 'a-icon', 'glyph', 'b', 'inside']) expect(screen.getAllByTestId(id)).toHaveLength(1);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    for (const id of ['a', 'b']) {
      const clip = clipOf(id) as HTMLElement;
      expect(clip).toHaveStyle({ width: '0px', height: '0px', opacity: '0', overflowX: 'hidden', position: 'absolute' });
      expect(clip.querySelectorAll('[id], [data-testid], button, [tabindex]')).toHaveLength(0);
      fireEvent.click(copyOf(id).querySelector('span') ?? copyOf(id));
    }
    expect(copyOf('a').querySelector('i')).not.toBeNull();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('draws one at once, up to half of maxWidth, its label free to wrap', () => {
    render(
      <ChoiceRow dataTestId="row" maxWidth={900}>
        <Button dataTestId="a">Agora</Button>
      </ChoiceRow>,
    );
    expect(row()).toHaveStyle({ opacity: '1', maxWidth: '450px', flexDirection: 'column' });
    expect(screen.getByTestId('a')).toHaveStyle({ alignSelf: 'stretch' });
    expect(labelOf('a', 'Agora')).not.toHaveStyle({ whiteSpace: 'nowrap' });
  });

  it('stacks three at once, whatever maxWidth says, and caps two at it', () => {
    const { rerender } = render(
      <ChoiceRow dataTestId="row" maxWidth={900}>
        <Button>A</Button>
        <Button>B</Button>
        <Button>C</Button>
      </ChoiceRow>,
    );
    expect(row()).toHaveStyle({ opacity: '1', flexDirection: 'column' });
    expect(window.getComputedStyle(row()).maxWidth).toBe('');
    rerender(two('B', { maxWidth: 900 }));
    expect(row()).toHaveStyle({ maxWidth: '900px' });
  });

  it('renders nothing for no option, null and false not counted', () => {
    const { container } = render(<ChoiceRow label="Q">{null}{false}</ChoiceRow>);
    expect(container).toBeEmptyDOMElement();
  });

  it('carries data-* on the row itself, and is a group only when named', () => {
    render(
      <ChoiceRow dataTestId="row" data-choices={2}>
        <Button>A</Button>
        <Button>B</Button>
      </ChoiceRow>,
    );
    expect(row()).toHaveAttribute('data-choices', '2');
    expect(screen.queryAllByRole('group')).toHaveLength(0);
  });

  it('shows two it cannot measure side by side once it is laid out', async () => {
    render(
      <ChoiceRow dataTestId="row">
        <i>A</i>
        <i>B</i>
      </ChoiceRow>,
    );
    layOut(row(), 300);
    await waitFor(() => expect(drawn()).toBe(true));
    expect(row()).toHaveStyle({ flexDirection: 'row' });
  });

  describe('with what the Button does besides', () => {
    const PHOTO = { fraction: 0.5, label: 'Enviando foto' };

    it('lets a fullWidth option fill its column or its row, and measures it by its label', async () => {
      render(
        <ChoiceRow dataTestId="row">
          <Button dataTestId="a" fullWidth>Agora</Button>
          <Button dataTestId="b" fullWidth>Depois</Button>
        </ChoiceRow>,
      );
      for (const [room, flexDirection] of [[400, 'row'], [200, 'column']] as const) {
        await measured(room, 120, 120);
        expect(row()).toHaveStyle({ flexDirection });
        for (const id of ['a', 'b']) {
          expect(screen.getByTestId(id)).toHaveStyle({ alignSelf: 'stretch', flexGrow: '1' });
          expect(copyOf(id)).toHaveStyle({ alignSelf: 'flex-start', flexGrow: '0', width: 'auto' });
        }
      }
    });

    it('leaves a fullWidth button beside the row at the width of its label', () => {
      render(
        <Box direction="row">
          {two()}
          <Button dataTestId="next" fullWidth>Continuar</Button>
        </Box>,
      );
      expect(screen.getByTestId('next')).not.toHaveStyle({ flexGrow: '1' });
    });

    it.each([
      ['a known fraction', PHOTO, ['a-progress-track', 'a-progress-fill', 'a-progress-label']],
      ['no fraction', { ...PHOTO, fraction: null }, ['a-progress-label', 'a-progress-spinner']],
    ])('copies an option that shows progress, %s, with its words and no test id, said once', async (_name, progress, ids) => {
      render(
        <ChoiceRow dataTestId="row">
          <Button dataTestId="a" progress={progress}>Agora</Button>
          <Button dataTestId="b">Depois</Button>
        </ChoiceRow>,
      );
      await measured(400, 100, 100);
      for (const id of ids) expect(screen.getAllByTestId(id)).toHaveLength(1);
      expect(clipOf('a')?.querySelectorAll('[id], [data-testid], [data-value]')).toHaveLength(0);
      expect(copyOf('a')).toHaveTextContent(PHOTO.label);
      // The spinner takes room beside the words, so the copy has it too.
      expect(copyOf('a').querySelectorAll('[role="progressbar"]')).toHaveLength(progress.fraction === null ? 1 : 0);
      expect(screen.getAllByRole('button', { name: PHOTO.label })).toEqual([screen.getByTestId('a')]);
      expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
    });

    it('measures the words of a progress that starts and ends', async () => {
      const pair = (progress?: typeof PHOTO) => (
        <ChoiceRow dataTestId="row">
          <Button dataTestId="a" progress={progress}>Agora</Button>
          <Button dataTestId="b">Depois</Button>
        </ChoiceRow>
      );
      const { rerender } = render(pair());
      await measured(400, 100, 100);
      const option = screen.getByTestId('a');
      const copy = copyOf('a');
      for (const [progress, words, width, flexDirection] of [[PHOTO, PHOTO.label, 260, 'column'], [undefined, 'Agora', 100, 'row']] as const) {
        rerender(pair(progress));
        expect(copyOf('a')).toBe(copy);
        expect(copy.textContent).toBe(words);
        layOut(copy, width);
        await waitFor(() => expect(row()).toHaveStyle({ flexDirection }));
        expect(screen.getByTestId('a')).toBe(option);
      }
    });
  });

  describe('the copy of an option that holds several children', () => {
    /** A component that draws what it is handed: a prop that is an element, and its children among others. */
    const Card = ({ extra, children }: { extra: React.ReactNode; children: React.ReactNode }) => (
      <div>
        <p>{extra}</p>
        <hr />
        {children}
      </div>
    );
    afterEach(() => vi.restoreAllMocks());
    const press = () => undefined;
    const LINE = 'Only until the end of today';
    const line = (shown: boolean) => (shown ? <span>{LINE}</span> : null);

    const SHAPES: Record<string, (shown: boolean) => React.ReactElement> = {
      'direct children': (shown) => (
        <RowButton aria-label="Home" dataTestId="a" onClick={press}><b>Home</b>{line(shown)}<i>Address</i></RowButton>
      ),
      'nested children': (shown) => (
        <RowButton aria-label="Home" dataTestId="a" onClick={press}><div><b>Home</b><div><b>12</b>{line(shown)}<i>Address</i></div></div></RowButton>
      ),
      'a keyed list': (shown) => (
        <RowButton aria-label="Home" dataTestId="a" onClick={press}>
          <b>Home</b>
          {['Rua', ...(shown ? [LINE] : []), 'Address'].map((text) => <i key={text}>{text}</i>)}
        </RowButton>
      ),
      'a fragment': (shown) => (
        <RowButton aria-label="Home" dataTestId="a" onClick={press}><><b>Home</b>{line(shown)}<i>Address</i></><b>12</b></RowButton>
      ),
      'an element given as a prop': (shown) => (
        <RowButton aria-label="Home" dataTestId="a" onClick={press}>
          <Card extra={<><b>Home</b>{line(shown)}<i>Address</i></>}><b>1</b><i>2</i></Card>
        </RowButton>
      ),
      'children a component hands on': (shown) => (
        <RowButton aria-label="Home" dataTestId="a" onClick={press}><Card extra="Home"><b>12</b>{line(shown)}<i>Address</i></Card></RowButton>
      ),
      'a Button with an icon and a label in parts': (shown) => (
        <Button dataTestId="a" icon={<><b>+</b>{line(shown)}<i>-</i></>}>Pay <b>12</b>{line(shown)}<i>now</i></Button>
      ),
      'a loading Button': (shown) => (
        <Button dataTestId="a" loading icon={<b>+</b>}>Pay <b>12</b>{line(shown)}<i>now</i></Button>
      ),
    };

    it.each(Object.keys(SHAPES))('follows %s as a middle one comes and goes, with no React error', async (shape) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const pair = (shown: boolean) => (
        <ChoiceRow dataTestId="row">
          {SHAPES[shape]?.(shown)}
          <Button dataTestId="b">Work</Button>
        </ChoiceRow>
      );
      const held = () => screen.getByTestId('a').textContent ?? '';
      /** As a browser does: the copy is as wide as what it really holds. */
      const settle = () => layOut(copyOf('a'), copyOf('a').textContent?.includes(LINE) ? 260 : 100);
      const { rerender } = render(pair(false));
      await measured(400, 100, 100);
      const last = Array.from(copyOf('a').querySelectorAll('i')).at(-1);
      expect(last).toBeDefined();

      for (const shown of [true, false, true, false, true, false]) {
        rerender(pair(shown));
        settle();
        expect(copyOf('a').textContent).toBe(held());
        expect(held().includes(LINE)).toBe(shown);
        await waitFor(() => expect(row()).toHaveStyle({ flexDirection: shown ? 'column' : 'row' }));
        // The one after it is the same element: a sibling's coming and going does not mount it again.
        expect(Array.from(copyOf('a').querySelectorAll('i')).at(-1)).toBe(last);
      }
      expect(error.mock.calls).toEqual([]);
    });
  });
});
