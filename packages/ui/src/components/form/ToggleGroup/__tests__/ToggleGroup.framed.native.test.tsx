/** `look="framed"` on native (FUT-8176): the frame, the parts, the inks, the press, disabled and quiet. */
import { cleanup, act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ThemeScope } from '../../../../provider/ThemeScope.native';
import { createUiTheme } from '../../../../tokens/theme';
import { ToggleGroup } from '../ToggleGroup.native';
import { surfaceDisabledOf } from '../ToggleGroup.tones';
import type { ToggleGroupProps } from '../ToggleGroup.types.native';

const { palette } = createUiTheme();
const greyed = surfaceDisabledOf(palette);

/** A theme colour as the DOM spells it back. */
function css(colour: string): string {
  const probe = document.createElement('div');
  probe.style.color = colour;
  return probe.style.color;
}

const layout: { notify?: ResizeObserverCallback } = {};

/** react-native-web reports `onLayout` through this; jsdom lays nothing out. */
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
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 20 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
afterAll(() => vi.unstubAllGlobals());

const options = [
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
  { value: 'android', label: 'Android', disabled: true },
];

function draw(props: Partial<ToggleGroupProps> = {}) {
  render(<ToggleGroup look="framed" variant="exclusive" options={options} value="windows" dataTestId="os" {...props} />);
  const part = (value: string) => screen.getByTestId(`os-item-${value}`);
  return { group: screen.getByTestId('os'), part };
}

const ink = (label: string) => getComputedStyle(screen.getByText(label)).color;

describe('ToggleGroup look="framed" (native)', () => {
  it('is one hairline frame, corner 6, padding 4, on paper, over the row', () => {
    const style = getComputedStyle(draw().group);
    expect([style.borderTopWidth, style.borderTopLeftRadius, style.paddingTop, style.paddingLeft]).toEqual(['1px', '6px', '4px', '4px']);
    expect([style.borderTopColor, style.backgroundColor]).toEqual([css(palette.divider), css(palette.background.paper)]);
    expect([style.alignSelf, style.flexDirection]).toEqual(['stretch', 'row']);
  });

  it('takes the paper of the host theme around it, frame and unchosen parts', () => {
    const base = createUiTheme();
    const host = { ...base, palette: { ...base.palette, background: { ...base.palette.background, paper: '#fde68a' } } };
    render(
      <ThemeScope theme={host}>
        <ToggleGroup look="framed" variant="exclusive" options={options} value="windows" dataTestId="os" />
      </ThemeScope>,
    );
    for (const id of ['os', 'os-item-linux']) {
      expect(getComputedStyle(screen.getByTestId(id)).backgroundColor).toBe(css('#fde68a'));
    }
  });

  it('draws equal grouped parts: margin, field corner, field height, no side padding of their own', () => {
    const style = getComputedStyle(draw().part('linux'));
    expect([style.flexBasis, style.flexGrow, style.minWidth]).toEqual(['0px', '1', '0px']);
    expect([style.marginTop, style.marginLeft, style.borderTopLeftRadius, style.minHeight]).toEqual(['4px', '4px', '8px', '40px']);
    expect(style.paddingLeft).toBe('0px');
  });

  it('keeps each label on one line, between spacers that shrink before it is cut', () => {
    const linux = draw().part('linux');
    const label = getComputedStyle(screen.getByText('Linux'));
    expect([label.whiteSpace, label.textOverflow]).toEqual(['nowrap', 'ellipsis']);
    const [before, content, after] = Array.from(linux.children) as HTMLElement[];
    for (const spacer of [before!, after!]) {
      expect([getComputedStyle(spacer).width, getComputedStyle(spacer).flexShrink]).toEqual(['16px', '1']);
    }
    expect([getComputedStyle(content!).flexShrink, getComputedStyle(content!).maxWidth]).toEqual(['0', '100%']);
  });

  it('takes the caller\'s labelWeight, labelSize, partMinHeight and partPaddingX', () => {
    const { part } = draw({ labelWeight: 'semibold', labelSize: 14, partMinHeight: 48, partPaddingX: 1.5 });
    const label = screen.getByText('Linux').style;
    expect([label.fontWeight, label.fontSize]).toEqual(['600', '14px']);
    expect(getComputedStyle(part('linux')).minHeight).toBe('48px');
    expect(getComputedStyle(part('linux').firstElementChild!).width).toBe('12px');
  });

  it('ignores groupHeight, tone and glass', () => {
    const { group, part } = draw({ groupHeight: 90, tone: 'field', glass: true });
    expect(getComputedStyle(group).height).toBe('');
    expect(getComputedStyle(part('linux')).marginTop).toBe('4px');
    expect(getComputedStyle(group).borderTopColor).toBe(css(palette.divider));
  });

  it('hugs its parts, holding every label at the widest one\'s width', async () => {
    const { group, part } = draw({ fullWidth: false });
    expect(getComputedStyle(group).alignSelf).toBe('flex-start');
    expect(getComputedStyle(part('linux')).flexBasis).toBe('auto');
    layOut(screen.getByText('Windows').parentElement!, 62);
    layOut(screen.getByText('Linux').parentElement!, 38);
    layOut(screen.getByText('Android').parentElement!, 50);
    await waitFor(() => {
      for (const value of ['windows', 'linux', 'android']) {
        expect(part(value).children[1]).toHaveStyle({ width: '63px' });
      }
    });
  });

  it('draws each label once, and holds no width over the row, measured or not', async () => {
    const { part } = draw();
    expect(screen.getAllByText('Windows')).toHaveLength(1);
    layOut(screen.getByText('Windows').parentElement!, 62);
    // react-native-web hands a layout over on a timer.
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect((part('windows').children[1] as HTMLElement).style.width).toBe('');
  });

  it('draws unchosen parts on paper in the text ink, the chosen one filled', () => {
    const { part } = draw();
    expect(getComputedStyle(part('linux')).backgroundColor).toBe(css(palette.background.paper));
    expect(ink('Linux')).toBe(css(palette.text.primary));
    expect(getComputedStyle(part('windows')).backgroundColor).toBe(css(palette.primary.main));
    expect(ink('Windows')).toBe(css(palette.primary.contrastText));
  });

  it('keeps a pressed part\'s ground', () => {
    const { part } = draw();
    for (const value of ['linux', 'windows']) {
      const resting = getComputedStyle(part(value)).backgroundColor;
      fireEvent.mouseDown(part(value));
      expect(getComputedStyle(part(value)).backgroundColor).toBe(resting);
    }
  });

  it('reads a disabled part disabled, the chosen one included', () => {
    const { part } = draw();
    expect(getComputedStyle(part('android')).backgroundColor).toBe(css(greyed.ground));
    expect(ink('Android')).toBe(css(greyed.ink));
    cleanup();
    const off = draw({ disabled: true });
    expect(getComputedStyle(off.part('windows')).backgroundColor).toBe(css(greyed.chosenGround));
    expect(ink('Windows')).toBe(css(greyed.chosenInk));
  });

  it('leaves the quiet choice the grouped look\'s own, the parts still equal', () => {
    const { part } = draw({ selection: 'quiet' });
    const style = getComputedStyle(part('windows'));
    expect([style.backgroundColor, style.borderTopWidth]).toEqual([css(palette.action.selected), '1px']);
    expect(ink('Windows')).toBe(css(palette.text.primary));
    expect(getComputedStyle(part('linux')).borderTopWidth).toBe('1px');
    expect(getComputedStyle(part('linux')).borderTopColor).toBe('rgba(0, 0, 0, 0)');
  });
});

/** An icon that says its size, as the icon sets' elements do. */
const Dot = (_: { size: number }): React.JSX.Element => <View />;

/** What each label takes on one line with nothing limiting it. */
const NATURAL: Record<string, number> = { A: 10, BB: 20, 'A much longer label': 200, 'A longer label': 150 };

/**
 * A hugging control under a layout that limits a row as a browser does: by the
 * width its label is held at and by the room a part has (`room`), unless the row
 * is out of flow. `settle` lays out until the held width stops changing and
 * answers how many passes changed it.
 */
function hugging() {
  const give = (width: number) => fake.set('room', width);
  /** The fake device: the room the parent gives, and how much bigger the words are drawn. */
  const fake = new Map([['room', 400], ['zoom', 1]]);
  const group = (label: string, { iconSize, labelSize }: { iconSize?: number; labelSize?: number } = {}) => (
    <ToggleGroup
      labelSize={labelSize}
      look="framed"
      fullWidth={false}
      variant="exclusive"
      options={[{ value: 'a', label, icon: iconSize === undefined ? undefined : <Dot size={iconSize} /> }, { value: 'b', label: 'BB' }]}
      value="a"
      dataTestId="os"
    />
  );
  const view = render(group('A'));
  const seat = (value: string) => screen.getByTestId(`os-item-${value}`).children[1] as HTMLElement;
  const held = () => seat('a').style.width;
  function report(value: string): void {
    const text = seat(value).querySelector('[dir]') as HTMLElement;
    const row = text.parentElement!;
    const outOfFlow = (node: HTMLElement): boolean =>
      node !== seat(value) && (getComputedStyle(node).position === 'absolute' || outOfFlow(node.parentElement!));
    const free = outOfFlow(row);
    const natural = NATURAL[text.textContent!]! * fake.get('zoom')!;
    const limit = Math.min(fake.get('room')!, parseFloat(seat(value).style.width) || Infinity);
    layOut(row, free ? natural : Math.min(natural, limit));
  }
  /** Lays out until the held width stops changing, and says how many times it changed. */
  async function settle(changes = 0): Promise<number> {
    const before = held();
    for (const value of ['a', 'b']) report(value);
    // react-native-web hands a layout over on a timer.
    await act(() => new Promise((done) => setTimeout(done, 5)));
    if (held() === before || changes === 8) return changes;
    return settle(changes + 1);
  }
  const relabel = (label: string) => view.rerender(group(label));
  /** The same words drawn bigger or smaller: a new type size, or an icon of a new size. */
  const resize = (drawn: { iconSize?: number; labelSize?: number }, times: number) => {
    fake.set('zoom', times);
    view.rerender(group('A', drawn));
  };
  const row = () => seat('a').querySelector('[dir]')!.parentElement;
  return { settle, held, relabel, resize, row, give };
}

describe('ToggleGroup look="framed" (native): a hugging control measures again', () => {
  it('settles on a longer label under the same value, without creeping', async () => {
    const control = hugging();
    await control.settle();
    expect(control.held()).toBe('21px');
    control.relabel('A much longer label');
    expect(await control.settle()).toBeLessThanOrEqual(2);
    expect(control.held()).toBe('201px');
    expect(screen.getAllByText('A much longer label')).toHaveLength(1);
  });

  it('holds the label\'s own width in a narrow parent, so a wider one needs no new measure', async () => {
    const control = hugging();
    control.give(100);
    control.relabel('A much longer label');
    await control.settle();
    control.give(400);
    expect(await control.settle()).toBe(0);
    expect(control.held()).toBe('201px');
  });

  it('measures again, on a new row, for a new type size or icon size', async () => {
    const control = hugging();
    await control.settle();
    const before = control.row();
    control.resize({ labelSize: 32 }, 2);
    // A device reports only a row it has not laid out before.
    expect(control.row()).not.toBe(before);
    expect(await control.settle()).toBeLessThanOrEqual(2);
    expect(control.held()).toBe('41px');
    control.resize({ labelSize: 32, iconSize: 24 }, 3);
    expect(await control.settle()).toBeLessThanOrEqual(2);
    expect(control.held()).toBe('61px');
    control.resize({ labelSize: 32, iconSize: 48 }, 4);
    expect(await control.settle()).toBeLessThanOrEqual(2);
    expect(control.held()).toBe('81px');
  });

  it('settles on a shorter label, one a narrow parent still cuts included', async () => {
    const control = hugging();
    control.give(100);
    control.relabel('A much longer label');
    await control.settle();
    control.relabel('A longer label');
    expect(await control.settle()).toBeLessThanOrEqual(2);
    expect(control.held()).toBe('151px');
    control.relabel('A');
    expect(await control.settle()).toBeLessThanOrEqual(2);
    expect(control.held()).toBe('21px');
  });
});
