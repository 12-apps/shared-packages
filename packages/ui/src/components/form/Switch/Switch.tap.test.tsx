/**
 * `tapSize` on the web Switch: a press beside the drawn control toggles it, once,
 * and only while it can be used. jsdom lays nothing out, so the area's size is
 * read from the CSS it states and overlaps are given by hand; the browser's own
 * hit testing is `TapSizeTest` in `Switch.test.stories.tsx`.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Switch } from './Switch';
import { nearestTapArea } from '../../../platform/tap-nearest';

const area = (id = 's'): HTMLLabelElement => screen.getByTestId(`${id}-tap-area`);

// The area arrives after the first mount; from here on every mount has it at once.
beforeAll(async () => {
  const { unmount } = render(<Switch dataTestId="s" tapSize={44} />);
  await screen.findByTestId('s-tap-area');
  unmount();
});

afterEach(() => {
  Reflect.deleteProperty(document, 'elementsFromPoint');
});

/** An element, the height its middle is at, and how far it reaches above and below that. */
type Laid = [element: HTMLElement, middle: number, reach?: number];

/** Lays these out, topmost first: a point meets the ones that reach it. */
const overlap = (laid: Laid[]): void => {
  for (const [element, middle, reach = 22] of laid) {
    element.getBoundingClientRect = () => new DOMRect(0, middle - reach, 50, reach * 2);
  }
  // eslint-disable-next-line test-flakiness/no-global-state-mutation -- jsdom has no hit testing; `afterEach` removes it.
  document.elementsFromPoint = (_x, y) =>
    laid.filter(([, middle, reach = 22]) => Math.abs(y - middle) <= reach).map(([element]) => element);
};

describe('Switch tapSize (web)', () => {
  it('draws no area and no extra attribute when unset', () => {
    const { container } = render(<Switch dataTestId="s" />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('s-tap-area')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain('<label');
    expect(container.innerHTML.toLowerCase()).not.toContain('tapsize');
  });

  it('writes no attribute of its own on the control when set', () => {
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(area().parentElement?.innerHTML.toLowerCase()).not.toContain('tapsize');
  });

  it('toggles from the area, and a row around it hears one click', () => {
    const onChange = vi.fn();
    const onRow = vi.fn();
    render(
      <div onClick={onRow}>
        <Switch dataTestId="s" tapSize={44} onChange={onChange} />
      </div>,
    );
    fireEvent.click(area());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[1]).toBe(true);
    expect(onRow).toHaveBeenCalledTimes(1);
  });

  it.each(['disabled', 'loading'] as const)('does nothing while %s', (flag) => {
    const onChange = vi.fn();
    render(<Switch dataTestId="s" tapSize={44} onChange={onChange} {...{ [flag]: true }} />);
    fireEvent.click(area());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows the pointer cursor only while it can be pressed', () => {
    const { rerender } = render(<Switch dataTestId="s" tapSize={44} />);
    expect(area()).toHaveStyle({ cursor: 'pointer' });
    rerender(<Switch dataTestId="s" tapSize={44} disabled />);
    expect(area()).not.toHaveStyle({ cursor: 'pointer' });
    rerender(<Switch dataTestId="s" tapSize={44} loading />);
    expect(area()).not.toHaveStyle({ cursor: 'pointer' });
  });

  it('adds nothing to the name, and works beside a visible label', () => {
    const onChange = vi.fn();
    render(<Switch dataTestId="s" tapSize={44} label="Notices" onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Notices' })).toBeInTheDocument();
    expect(area()).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(area());
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['default', 14, 44],
    ['compact', 12.6, 44],
    ['comfortable', 15.4, 48.4],
  ])('is at least 44px at the %s density', (_name, fontSize, expected) => {
    render(
      <ThemeProvider theme={createTheme({ typography: { fontSize } })}>
        <Switch dataTestId="s" tapSize={44} />
      </ThemeProvider>,
    );
    const { width, height } = getComputedStyle(area().querySelector('rect') as SVGRectElement);
    const [, rem] = /^max\(100%, ([\d.]+)rem\)$/.exec(width) ?? [];
    expect(Number(rem) * 16).toBeCloseTo(expected, 1);
    expect(height).toBe(width);
  });

  it('is only as large as the control itself, so a list never scrolls for it', () => {
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(area()).toHaveStyle({ position: 'absolute', inset: '0' });
    expect(area().querySelector('svg')).toHaveStyle({ position: 'absolute', width: '100%', height: '100%', overflow: 'visible' });
  });

  it('is reached through the drawing, except where the input itself is', () => {
    render(<Switch dataTestId="s" tapSize={44} />);
    const input = screen.getByTestId('s');
    expect(getComputedStyle(input.closest('.MuiSwitch-root') as Element).pointerEvents).toBe('none');
    expect(getComputedStyle(input.closest('.MuiSwitch-switchBase') as Element).pointerEvents).toBe('auto');
  });

  it.each([
    ['off', false, 0],
    ['on', true, -100],
  ])('keeps the invisible input inside the drawing while %s', (_name, checked, left) => {
    render(<Switch dataTestId="s" tapSize={44} checked={checked} />);
    // Two thumbs wide, on the side the track is: MUI's own is three, one of them past the control.
    const style = getComputedStyle(screen.getByTestId('s'));
    expect(style.width).toBe('200%');
    expect(Number.parseFloat(style.left)).toBe(left);
  });

  it('gives a touch two rows share to the nearer switch', () => {
    const first = vi.fn();
    const second = vi.fn();
    render(
      <>
        <Switch dataTestId="a" tapSize={44} onChange={first} />
        <Switch dataTestId="b" tapSize={44} onChange={second} />
      </>,
    );
    overlap([[area('b'), 45], [area('a'), 15]]);

    fireEvent.click(area('b'), { clientX: 25, clientY: 29 });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    // eslint-disable-next-line test-flakiness/no-focus-check -- the press focuses it synchronously, inside `fireEvent`.
    expect(screen.getByTestId('a')).toHaveFocus();

    fireEvent.click(area('b'), { clientX: 25, clientY: 31 });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('gives a touch nearer a disabled switch to nobody', () => {
    const live = vi.fn();
    render(
      <>
        <Switch dataTestId="a" tapSize={44} disabled />
        <Switch dataTestId="b" tapSize={44} onChange={live} />
      </>,
    );
    overlap([[area('b'), 45], [area('a'), 15]]);
    fireEvent.click(area('b'), { clientX: 25, clientY: 29 });
    expect(live).not.toHaveBeenCalled();
  });

  it('does nothing from the area of a switch that is hidden', () => {
    const onChange = vi.fn();
    render(
      <>
        <Switch dataTestId="s" tapSize={44} onChange={onChange} />
        <div data-testid="header" />
      </>,
    );
    overlap([[screen.getByTestId('header'), 10, 10], [area(), 15]]);
    fireEvent.click(area(), { clientX: 25, clientY: 30 });
    expect(onChange).not.toHaveBeenCalled();
    // eslint-disable-next-line test-flakiness/no-focus-check -- a press focuses synchronously, inside `fireEvent`.
    expect(screen.getByTestId('s')).not.toHaveFocus();
  });

  /** Two clickable rows, `a` at 15 and `b` at 45, under a header that ends at `edge`. */
  const clickableRows = (edge: number, flags: { disabled?: boolean } = {}) => {
    const heard = { a: vi.fn(), b: vi.fn(), rowA: vi.fn(), rowB: vi.fn() };
    render(
      <>
        <div onClick={heard.rowA}>
          <Switch dataTestId="a" tapSize={44} onChange={heard.a} {...flags} />
        </div>
        <div onClick={heard.rowB}>
          <Switch dataTestId="b" tapSize={44} onChange={heard.b} />
        </div>
        <div data-testid="header" />
      </>,
    );
    overlap([[screen.getByTestId('header'), edge / 2, edge / 2], [area('b'), 45], [area('a'), 15]]);
    return heard;
  };

  it('lets the row under it hear, once, a press that no switch answers', () => {
    const heard = clickableRows(20);
    // `false`: the label's own default, which would toggle the hidden switch, is prevented.
    expect(fireEvent.click(area('a'), { clientX: 25, clientY: 21 })).toBe(false);
    expect(heard.rowA).toHaveBeenCalledTimes(1);
    expect(heard.a).not.toHaveBeenCalled();
    expect(heard.rowB).not.toHaveBeenCalled();
  });

  it('lets the row under it hear, once, a press on a switch that cannot be used', () => {
    const heard = clickableRows(0, { disabled: true });
    fireEvent.click(area('a'), { clientX: 25, clientY: 15 });
    expect(heard.rowA).toHaveBeenCalledTimes(1);
    expect(heard.a).not.toHaveBeenCalled();
  });

  it('gives a press another switch answers to the row of that switch only', () => {
    const heard = clickableRows(20);
    fireEvent.click(area('a'), { clientX: 25, clientY: 24 });
    expect(heard.b).toHaveBeenCalledTimes(1);
    expect(heard.rowB).toHaveBeenCalledTimes(1);
    expect(heard.rowA).not.toHaveBeenCalled();
  });

  it('focuses its own switch without scrolling to it, and toggles it once', () => {
    const onChange = vi.fn();
    render(<Switch dataTestId="s" tapSize={44} onChange={onChange} />);
    const focus = vi.spyOn(screen.getByTestId('s'), 'focus');
    fireEvent.click(area());
    expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
    // eslint-disable-next-line test-flakiness/no-focus-check -- a press focuses synchronously, inside `fireEvent`.
    expect(screen.getByTestId('s')).toHaveFocus();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('nearestTapArea', () => {
  it('keeps the area the browser chose where hit testing is missing', () => {
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(nearestTapArea(area(), 0, 0)).toBe(area());
  });

  /** A switch at 45 over one at 15, with what lies between them in the paint order. */
  const stacked = (between: React.ReactElement): void => {
    render(
      <>
        {between}
        <Switch dataTestId="a" tapSize={44} />
        <Switch dataTestId="b" tapSize={44} />
      </>,
    );
    overlap([[area('b'), 45], [screen.getByTestId('between'), 15], [area('a'), 15]]);
  };

  it('never goes to a switch that something covers', () => {
    stacked(<div data-testid="between" />);
    expect(nearestTapArea(area('b'), 25, 29)).toBe(area('b'));
  });

  it('never goes to a label that is not a touch area', () => {
    stacked(<label data-testid="between" />);
    expect(nearestTapArea(area('b'), 25, 29)).toBe(area('b'));
  });

  it('looks past the parts of a switch it already met', () => {
    render(
      <>
        <Switch dataTestId="a" tapSize={44} />
        <Switch dataTestId="b" tapSize={44} />
      </>,
    );
    overlap([[area('b'), 45], [screen.getByTestId('b'), 45, 17], [area('a'), 15]]);
    expect(nearestTapArea(area('b'), 25, 29)).toBe(area('a'));
  });

  /** A header over a switch at 15, above one in sight at 45; the header ends at `edge`. */
  const underHeader = (edge: number): void => {
    render(
      <>
        <Switch dataTestId="a" tapSize={44} />
        <Switch dataTestId="b" tapSize={44} />
        <div data-testid="header" />
      </>,
    );
    overlap([[screen.getByTestId('header'), edge / 2, edge / 2], [area('b'), 45], [area('a'), 15]]);
  };

  it('gives a press on a hidden switch to the nearest one in sight', () => {
    underHeader(20);
    expect(nearestTapArea(area('a'), 25, 24)).toBe(area('b'));
  });

  it('gives a press on a hidden switch to nobody when no other is under it', () => {
    underHeader(20);
    expect(nearestTapArea(area('a'), 25, 21)).toBeUndefined();
  });

  it('keeps the whole area of a switch whose middle is in sight', () => {
    underHeader(14);
    expect(nearestTapArea(area('a'), 25, 21)).toBe(area('a'));
  });

  /** A switch whose middle is at `middle`, 17 each way. jsdom's window is 768 tall; a browser finds nothing outside it. */
  const atPageEdge = (middle: number, cover?: Laid): void => {
    render(<Switch dataTestId="a" tapSize={44} />);
    overlap([...(cover ? [cover] : []), [area('a'), middle, 17]]);
    const hit = document.elementsFromPoint.bind(document);
    // eslint-disable-next-line test-flakiness/no-global-state-mutation -- a browser finds nothing out there; `afterEach` removes it.
    document.elementsFromPoint = (x, y) => (y < 0 || y >= 768 ? [] : hit(x, y));
  };

  it.each([
    ['above', -17, 1],
    ['just above', -17.5, 1],
    ['below', 785, 767],
    ['just below', 785.5, 767],
  ])('gives nothing to a switch out of the viewport, %s', (_name, middle, y) => {
    atPageEdge(middle);
    expect(nearestTapArea(area('a'), 25, y)).toBeUndefined();
  });

  it.each([
    ['top', -10, 3],
    ['bottom', 778, 765],
  ])('keeps the area of a switch partly in sight at the %s of the viewport', (_name, middle, y) => {
    atPageEdge(middle);
    expect(nearestTapArea(area('a'), 25, y)).toBe(area('a'));
  });

  it('gives nothing to a switch partly past the top of the viewport, the rest under a header', () => {
    const header = document.createElement('div');
    atPageEdge(-10, [header, 4, 4]);
    expect(nearestTapArea(area('a'), 60, 3)).toBeUndefined();
  });

  it('is not hidden by the invisible area of a neighbour', () => {
    render(
      <>
        <Switch dataTestId="a" tapSize={44} />
        <Switch dataTestId="b" tapSize={44} />
      </>,
    );
    overlap([[area('b'), 33], [area('a'), 15]]);
    expect(nearestTapArea(area('b'), 25, 20)).toBe(area('a'));
  });

  it('is hidden by the drawing of another switch', () => {
    render(
      <>
        <Switch dataTestId="a" tapSize={44} />
        <Switch dataTestId="b" tapSize={44} />
      </>,
    );
    overlap([[screen.getByTestId('b'), 20, 17], [area('b'), 20], [area('a'), 15]]);
    expect(nearestTapArea(area('a'), 25, -4)).toBeUndefined();
  });

  /** A header 20 tall with a switch of its own at 10, over a row at 19 whose drawing ends at 36. */
  const headerSwitch = (): void => {
    render(
      <>
        <Switch dataTestId="a" tapSize={44} />
        <div data-testid="header">
          <Switch dataTestId="h" tapSize={44} />
        </div>
      </>,
    );
    overlap([[area('h'), 10], [screen.getByTestId('header'), 10, 10], [screen.getByTestId('a'), 19, 17], [area('a'), 19]]);
  };

  it('gives the drawing still in sight to its own switch, though its middle is hidden', () => {
    headerSwitch();
    expect(nearestTapArea(area('h'), 25, 24)).toBe(area('a'));
  });

  it('gives a press beside that drawing to the switch in sight', () => {
    headerSwitch();
    expect(nearestTapArea(area('h'), 25, 14)).toBe(area('h'));
    overlap([[area('h'), 10], [screen.getByTestId('header'), 10, 10], [area('a'), 19]]);
    expect(nearestTapArea(area('h'), 25, 24)).toBe(area('h'));
  });
});
