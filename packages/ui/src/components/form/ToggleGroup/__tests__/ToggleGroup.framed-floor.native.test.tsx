/** The `framed` look's floor-filter variants on native (FUT-9158): top icons, the inverse choice, the raised frame, a regular label, content-wide parts. */
import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ThemeScope } from '../../../../provider/ThemeScope.native';
import { createUiTheme } from '../../../../tokens/theme';
import { ToggleGroup } from '../ToggleGroup.native';
import type { ToggleGroupProps } from '../ToggleGroup.types.native';
import { contrastOf } from './framed-floor-contrast';

const { palette } = createUiTheme();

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
  { value: 'all', label: 'Todas' },
  { value: 'busy', label: 'Ocupadas' },
  { value: 'free', label: 'Livres', disabled: true },
];

/** The labels' widths the ruler is told: the widest is held at 63px, one over its own. */
const WIDTHS = [['Todas', 40], ['Ocupadas', 62], ['Livres', 58]] as const;

function draw(props: Partial<ToggleGroupProps> = {}, mode: 'light' | 'dark' = 'light') {
  const view = render(
    <ThemeScope theme={createUiTheme({ mode })}>
      <ToggleGroup look="framed" variant="exclusive" options={options} value="all" dataTestId="floor" {...props} />
    </ThemeScope>,
  );
  const part = (value: string) => screen.getByTestId(`floor-item-${value}`);
  return { group: screen.getByTestId('floor'), part, unmount: view.unmount };
}

/** The words as written: the ruler joins its letters so no search finds them. */
const words = (element: Element) => element.textContent!.replace(/\u2060/g, '');

/** Every row drawing `label` inside the control, seen or unseen. */
const rowsOf = (label: string): HTMLElement[] =>
  Array.from(screen.getByTestId('floor').querySelectorAll('[dir]'))
    .filter((text) => words(text) === label)
    .map((text) => text.parentElement!);

function report(): void {
  for (const [label, width] of WIDTHS) {
    for (const row of rowsOf(label)) layOut(row, width);
  }
}

/** What a framed control's frame, parts, rows and labels resolve to, to compare two drawings. */
function drawn(props: Partial<ToggleGroupProps>): string[][] {
  const view = draw(props);
  // The inline style first: jsdom computes neither a weight nor a gap.
  const picked = (element: HTMLElement, keys: readonly (keyof CSSStyleDeclaration)[]) => {
    const style = getComputedStyle(element);
    return keys.map((key) => String(element.style[key] || style[key]));
  };
  const found = [
    picked(view.group, ['backgroundColor', 'borderTopColor', 'borderTopWidth', 'minWidth', 'maxWidth', 'alignSelf', 'paddingLeft']),
    ...['all', 'busy', 'free'].map((value) => picked(view.part(value), ['backgroundColor', 'minWidth', 'flexBasis', 'flexGrow', 'marginLeft'])),
    ...['Todas', 'Ocupadas', 'Livres'].map((label) => picked(screen.getByText(label), ['color', 'fontWeight', 'maxWidth'])),
    ...['Todas', 'Ocupadas', 'Livres'].map((label) => picked(screen.getByText(label).parentElement!, ['flexDirection', 'gap'])),
    [String(rowsOf('Todas').length)],
  ];
  view.unmount();
  return found;
}

describe('ToggleGroup look="framed" (native): iconPosition, selection, frame and labelWeight', () => {
  it('top makes the framed label row a column, the ruler\'s rows too', () => {
    draw({ iconPosition: 'top', fullWidth: false });
    const rows = rowsOf('Ocupadas');
    expect(rows).toHaveLength(2);
    for (const stack of rows) {
      const style = getComputedStyle(stack);
      // The row's own cap is a StyleSheet class, so the computed read is the one that sees it.
      expect([style.flexDirection, style.alignItems, stack.style.gap, style.maxWidth]).toEqual(['column', 'center', '1px', '100%']);
    }
  });

  // The inline style: react-native-web computes `max-width: 100%` for every one-line text, stacked or not.
  it('top holds the label to its part\'s width, in the part and in the ruler, and left does not', () => {
    const labelsOf = () => rowsOf('Ocupadas').map((stack) => stack.querySelector<HTMLElement>('[dir]')!.style.maxWidth);
    const top = draw({ iconPosition: 'top', fullWidth: false });
    expect(labelsOf()).toEqual(['100%', '100%']);
    top.unmount();
    draw({ iconPosition: 'left', fullWidth: false });
    expect(labelsOf()).toEqual(['', '']);
  });

  it('top leaves a grouped part\'s row a row', () => {
    const { part } = draw({ iconPosition: 'top', look: 'grouped' });
    const columns = Array.from(part('busy').querySelectorAll('*')).filter((element) => getComputedStyle(element).flexDirection === 'column' && element.querySelector('[dir]'));
    expect(columns.filter((element) => (element as HTMLElement).style.gap === '1px')).toEqual([]);
    expect(screen.getByText('Ocupadas').style.maxWidth).toBe('');
  });

  it('inverse paints text.primary under background.default ink', () => {
    for (const mode of ['light', 'dark'] as const) {
      const theme = createUiTheme({ mode });
      const shown = draw({ selection: 'inverse' }, mode);
      expect(getComputedStyle(shown.part('all')).backgroundColor).toBe(css(theme.palette.text.primary));
      expect(getComputedStyle(screen.getByText('Todas')).color).toBe(css(theme.palette.background.default));
      expect(getComputedStyle(shown.part('busy')).backgroundColor).toBe(css(theme.palette.background.paper));
      expect(getComputedStyle(screen.getByText('Ocupadas')).color).toBe(css(theme.palette.text.primary));
      shown.unmount();
    }
  });

  it('a disabled chosen part still greys under inverse', () => {
    const { part } = draw({ selection: 'inverse', disabled: true });
    expect(getComputedStyle(part('all')).backgroundColor).not.toBe(css(palette.text.primary));
    expect(getComputedStyle(screen.getByText('Todas')).color).not.toBe(css(palette.background.default));
  });

  it('raised frame draws paper and divider', () => {
    const { group, part } = draw({ frame: 'raised' });
    const style = getComputedStyle(group);
    expect([style.backgroundColor, style.borderTopColor, style.borderTopWidth]).toEqual([css(palette.background.paper), css(palette.divider), '1px']);
    expect(getComputedStyle(part('busy')).backgroundColor).toBe(css(palette.background.paper));
  });

  it('regular draws 400', () => {
    draw({ labelWeight: 'regular' });
    expect(screen.getByText('Ocupadas').style.fontWeight).toBe('400');
  });
});

describe('ToggleGroup look="framed" (native): partMinWidth="content"', () => {
  it('content mounts the ruler under fullWidth', () => {
    draw({ partMinWidth: 'content' });
    expect(rowsOf('Ocupadas')).toHaveLength(2);
  });

  for (const fullWidth of [true, false]) {
    const where = fullWidth ? 'under fullWidth' : 'hugging';

    it(`after the ruler reports, each part's minWidth is the widest label plus two side paddings (${where})`, async () => {
      const { part } = draw({ partMinWidth: 'content', fullWidth });
      report();
      await waitFor(() => {
        // 63 (the widest label, one over its 62) + 2 x 16.
        for (const value of ['all', 'busy', 'free']) expect(part(value).style.minWidth).toBe('95px');
      });
    });

    it(`under content the frame has no maxWidth and its minWidth is the options' count times (part minWidth plus two margins) plus twice the padding and border (${where})`, async () => {
      const { group } = draw({ partMinWidth: 'content', fullWidth });
      report();
      // 3 x (95 + 2 x 4) + 2 x (4 + 1).
      await waitFor(() => expect(group.style.minWidth).toBe('319px'));
      expect(getComputedStyle(group).maxWidth).toBe('');
    });
  }

  it('takes the caller\'s side padding into the least width', async () => {
    const { group, part } = draw({ partMinWidth: 'content', partPaddingX: 1 });
    report();
    await waitFor(() => expect(part('busy').style.minWidth).toBe('79px'));
    expect(group.style.minWidth).toBe('271px');
  });

  it('before a report the frame has no minWidth', () => {
    const { group } = draw({ partMinWidth: 'content' });
    expect([group.style.minWidth, getComputedStyle(group).minWidth]).toEqual(['', getComputedStyle(draw({ dataTestId: 'plain' }).group).minWidth]);
  });

  it('before a report the parts keep minWidth 0', () => {
    const { part } = draw({ partMinWidth: 'content' });
    for (const value of ['all', 'busy', 'free']) expect(getComputedStyle(part(value)).minWidth).toBe('0px');
  });

  it('holds nothing for a number, which framed keeps ignoring', async () => {
    const { group, part } = draw({ partMinWidth: 120 });
    expect(rowsOf('Ocupadas')).toHaveLength(1);
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect([group.style.minWidth, getComputedStyle(part('busy')).minWidth]).toEqual(['', '0px']);
  });
});

describe('ToggleGroup (native): the other looks ignore the framed look\'s values', () => {
  /** The frame's and each part's inline least width, and how many rows draw one label. */
  const widthsOf = (props: Partial<ToggleGroupProps>, told: boolean): string[] => {
    const shown = draw(props);
    if (told) report();
    const found = [shown.group.style.minWidth, ...['all', 'busy', 'free'].map((value) => shown.part(value).style.minWidth), String(rowsOf('Ocupadas').length)];
    shown.unmount();
    return found;
  };

  for (const look of ['segmented', 'fit', 'grouped'] as const) {
    it(`${look} mounts no ruler for content and keeps its own least widths`, () => {
      const own = widthsOf({ look }, false);
      expect(own.at(-1)).toBe('1');
      expect(widthsOf({ look, partMinWidth: 'content' }, false)).toEqual(own);
      expect(widthsOf({ look, partMinWidth: 'content', fullWidth: false }, true)).toEqual(widthsOf({ look, fullWidth: false }, false));
    });
  }

  it('segmented still takes a number as its parts\' least width', () => {
    expect(widthsOf({ look: 'segmented', partMinWidth: 120 }, false).slice(1, 4)).toEqual(['120px', '120px', '120px']);
  });

  for (const look of ['grouped', 'segmented', 'fit'] as const) {
    it(`${look} draws inverse as fill`, () => {
      const paintOf = (selection: ToggleGroupProps['selection']): string[] => {
        const canvas = draw({ look, selection });
        const found = [canvas.part('all').style.backgroundColor, screen.getByText('Todas').style.color, canvas.part('busy').style.backgroundColor];
        canvas.unmount();
        return found;
      };
      const inverse = paintOf('inverse');
      expect(inverse).toEqual(paintOf('fill'));
      expect(inverse[0]).toBe(css(palette.primary.main));
      expect(inverse[1]).toBe(css(palette.primary.contrastText));
    });
  }
});

describe('ToggleGroup (native): the other looks under top, raised and regular', () => {
  /** The frame, the unchosen part and its label, and the first row holding a label, as one look draws them. */
  const lookOf = (props: Partial<ToggleGroupProps>): string[] => {
    const staged = draw(props);
    const busy = staged.part('busy');
    const label = screen.getByText('Ocupadas');
    const row = label.parentElement!;
    const frame = getComputedStyle(staged.group);
    const found = [
      frame.backgroundColor, frame.borderTopColor, busy.style.backgroundColor || getComputedStyle(busy).backgroundColor,
      label.style.color, label.style.maxWidth, getComputedStyle(row).flexDirection, row.style.gap,
    ];
    staged.unmount();
    return found;
  };

  for (const look of ['grouped', 'segmented', 'fit'] as const) {
    it(`${look} draws the same row under top`, () => {
      const own = lookOf({ look });
      expect(own.slice(4)).toEqual(['', 'row', '']);
      expect(lookOf({ look, iconPosition: 'top' })).toEqual(own);
    });

    it(`${look} draws the same frame and ground under raised`, () => {
      expect(lookOf({ look, frame: 'raised' })).toEqual(lookOf({ look }));
    });
  }

  it('grouped draws regular as 400 and the segmented looks keep 500', () => {
    const weightOf = (props: Partial<ToggleGroupProps>): string => {
      const mounted = draw(props);
      const found = screen.getByText('Ocupadas').style.fontWeight;
      mounted.unmount();
      return found;
    };
    expect(weightOf({ look: 'grouped', labelWeight: 'regular' })).toBe('400');
    expect(weightOf({ look: 'segmented', labelWeight: 'regular' })).toBe('500');
    expect(weightOf({ look: 'fit', labelWeight: 'regular' })).toBe('500');
  });
});

describe('ToggleGroup look="framed" (native): what the new props leave alone', () => {
  it('each new prop unset keeps today\'s framed style', () => {
    const today = drawn({});
    expect(drawn({ iconPosition: 'left', frame: 'paper', selection: 'fill', labelWeight: 'medium', partMinWidth: undefined })).toEqual(today);
    expect(today[0]!.slice(0, 3)).toEqual([css(palette.background.paper), css(palette.divider), '1px']);
    expect(today[1]![0]).toBe(css(palette.primary.main));
    expect(today[4]![1]).toBe('500');
    expect(today[7]![0]).toBe('row');
    expect(today[10]).toEqual(['1']);
  });
});

describe('ToggleGroup look="framed" (native): the inverse choice reads, by day and by night', () => {
  for (const mode of ['light', 'dark'] as const) {
    for (const frame of ['paper', 'raised'] as const) {
      it(`labels clear 4.5:1 on the ${frame} frame (${mode})`, () => {
        const { group, part } = draw({ selection: 'inverse', frame }, mode);
        const ground = getComputedStyle(group).backgroundColor;
        expect(getComputedStyle(part('busy')).backgroundColor).toBe(ground);
        expect(contrastOf(getComputedStyle(screen.getByText('Todas')).color, getComputedStyle(part('all')).backgroundColor, ground)).toBeGreaterThanOrEqual(4.5);
        expect(contrastOf(getComputedStyle(screen.getByText('Ocupadas')).color, ground)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
