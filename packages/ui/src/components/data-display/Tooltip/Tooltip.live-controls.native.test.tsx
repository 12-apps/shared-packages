/**
 * The `Tooltip` over a control that is on: a hold opens the hint and does not
 * press, a tap still presses, and the caller's own two handlers still run.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Button } from '../../form/Button/Button.native';
import { FormHoldProvider, useFormHold } from '../../form/FormHold/FormHold';
import { HeaderButton } from '../../form/HeaderButton/HeaderButton.native';
import { Toggle } from '../../form/Toggle/Toggle.native';
import { ToggleGroup } from '../../form/ToggleGroup/ToggleGroup.native';
import { Carousel } from '../Carousel/Carousel.native';
import { Chart } from '../Chart/Chart.native';
import { SpecChart } from '../Chart/SpecChart.native';
import { parseChartSpec } from '../Chart/spec-kinds.native';
import { RowButton } from '../../layout/RowButton/RowButton.native';
import { TargetCard } from '../../layout/TargetCard/TargetCard.native';
import { Link } from '../../navigation/Link/Link.native';
import type { NavigationBinding } from '../../navigation/Link/Link.types.native';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/** A browser's `Text` has no long press, a device's has: what a `Text` is given is kept here. */
const texts = vi.hoisted((): Array<Record<string, unknown>> => []);
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    texts.push(props);
    return createElement(native.Text as React.ComponentType<Record<string, unknown>>, { ...props, ref });
  });
  Kept.displayName = 'Text';
  return { ...native, Text: Kept };
});

/** What the link’s own `Text` was given last. */
const lastLinkText = (): Record<string, unknown> => texts.filter((props) => props.role === 'link').at(-1) ?? {};

const HINT = 'Mesa sem pedidos em aberto';
const noop = (): void => undefined;
const navigate = vi.fn();
const BINDING: NavigationBinding = {
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
  useHref: (to) => String(to),
};

/** An upload under way, so the form holds its submit. */
function Uploading(): null {
  useFormHold('photo', true);
  return null;
}

let layout: LaidOut;
beforeEach(() => {
  texts.splice(0);
  navigate.mockClear();
  vi.useFakeTimers();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 40 });
});
afterEach(() => {
  layout.undo();
  vi.useRealTimers();
});

const draw = (child: React.ReactElement, uploading = false): void => {
  render(
    <UiProvider>
      <NavigationProvider binding={BINDING}>
        <PortalHost>
          <FormHoldProvider>
            {uploading ? <Uploading /> : null}
            <Tooltip title={HINT} dataTestId="tip">
              {child}
            </Tooltip>
          </FormHoldProvider>
        </PortalHost>
      </NavigationProvider>
    </UiProvider>,
  );
};
const bubble = (): string | undefined => screen.queryByTestId('tip-content')?.textContent ?? undefined;

/** A finger down, `ms` later up again, and the click a browser sends after it. */
const press = (node: HTMLElement, ms: number): void => {
  act(() => {
    fireEvent.mouseDown(node, { button: 0 });
    vi.advanceTimersByTime(ms);
  });
  act(() => {
    fireEvent.mouseUp(node, { button: 0 });
    fireEvent.click(node);
  });
};

/** The caller's own two, handed to a control whose types may not name them. */
const own = () => ({ onLongPress: vi.fn(), onPressIn: vi.fn() });

type Make = (acts: () => void, extra: object) => React.ReactElement;
const CONTROLS: Array<[string, Make, string]> = [
  ['a Toggle with onChange alone', (acts, extra) => <Toggle value="b" onChange={acts} {...extra}>Negrito</Toggle>, 'Negrito'],
  ['a Toggle with onClick', (acts, extra) => <Toggle value="b" onClick={acts} {...extra}>Negrito</Toggle>, 'Negrito'],
  ['a RowButton', (acts, extra) => <RowButton aria-label="Mesa 4" onClick={acts} {...extra}>Mesa 4</RowButton>, 'Mesa 4'],
  ['a HeaderButton', (acts, extra) => <HeaderButton text="Imprimir" icon="⎙" onClick={acts} {...extra} />, '⎙'],
  ['a TargetCard', (acts, extra) => <TargetCard heading="Salão" onClick={acts} {...extra} />, 'Salão'],
  ['a Link drawn as a button, with `to` alone', (_acts, extra) => <Link to="/mesas" appearance="button" {...extra}>Mesas</Link>, 'Mesas'],
  ['a Link drawn as a button, with onClick', (acts, extra) => <Link to="/mesas" appearance="button" onClick={acts} {...extra}>Mesas</Link>, 'Mesas'],
];

describe.each(CONTROLS)('%s', (name, make, label) => {
  const moves = name.includes('`to` alone');

  it('opens the hint on a hold, and the release does not press', () => {
    const acts = vi.fn();
    const mine = own();
    draw(make(acts, mine));
    press(screen.getByText(label), 600);
    expect(bubble()).toBe(HINT);
    expect(acts).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(mine.onPressIn).toHaveBeenCalledTimes(1);
    expect(mine.onLongPress).toHaveBeenCalledTimes(1);
  });

  it('still presses on a short press', () => {
    const acts = vi.fn();
    draw(make(acts, {}));
    press(screen.getByText(label), 50);
    expect(moves ? navigate : acts).toHaveBeenCalledTimes(1);
    expect(bubble()).toBeUndefined();
  });
});

describe.each<[string, object]>([
  ['with `to` alone', {}],
  ['with onClick', { onClick: noop }],
])('a text Link %s', (_name, extra) => {
  it('hands its text the hold, which opens the hint, and the caller’s own two still run', () => {
    const mine = own();
    draw(<Link to="/mesas" {...extra} {...mine}>Mesas</Link>);
    const given = lastLinkText();
    act(() => (given.onPressIn as () => void)());
    act(() => (given.onLongPress as () => void)());
    expect(bubble()).toBe(HINT);
    expect(mine.onPressIn).toHaveBeenCalledTimes(1);
    expect(mine.onLongPress).toHaveBeenCalledTimes(1);
  });
});

const SPEC = parseChartSpec({ type: 'bar', xAxis: { key: 'name' }, series: [{ key: 'total', label: 'Total' }] });
const COPY = { previous: 'Anterior', next: 'Próximo' } as never;

/** A finger on the wrapper’s own layer: what a browser gives a control that refuses every press. */
describe.each<[string, (acts: () => void) => React.ReactElement]>([
  ['a submit Button its busy form holds, with onClick', (acts) => <Button type="submit" onClick={acts}>Salvar</Button>],
  ['a submit Button its busy form holds, bare', () => <Button type="submit">Salvar</Button>],
  ['an empty Carousel with onClick', (acts) => <Carousel items={[]} copy={COPY} onClick={acts} />],
  ['an empty Chart with onClick', (acts) => <Chart type="bar" data={[]} series={[{ dataKey: 'total' }]} onClick={acts} />],
  ['an empty SpecChart with onClick', (acts) => <SpecChart spec={SPEC} data={[]} onClick={acts} />],
])('%s', (_name, make) => {
  it('opens the hint on a hold, and presses nothing', () => {
    const acts = vi.fn();
    draw(make(acts), true);
    press(screen.getByTestId('tip-cover'), 600);
    expect(bubble()).toBe(HINT);
    expect(acts).not.toHaveBeenCalled();
  });
});

describe('a submit Button held by its busy form', () => {
  it('is left as it was while the form is not busy', () => {
    const acts = vi.fn();
    draw(<Button type="submit" onClick={acts}>Salvar</Button>);
    expect(screen.queryAllByTestId('tip-cover')).toHaveLength(0);
    press(screen.getByText('Salvar'), 50);
    expect(acts).toHaveBeenCalledTimes(1);
  });
});

describe.each<[string, (data: Array<{ name: string; total: number }>) => React.ReactElement]>([
  ['a Chart', (data) => <Chart type="bar" data={data} series={[{ dataKey: 'total' }]} animate={false} />],
  ['a SpecChart', (data) => <SpecChart spec={SPEC} data={data} />],
])('%s in a box it can be drawn in', (_name, make) => {
  /** The size is read in a timer, and the plot is drawn from what was read. */
  const drawLaidOut = (child: React.ReactElement): void => {
    layout.grow({ width: 320, height: 300 });
    draw(child);
    act(() => {
      vi.advanceTimersByTime(100);
    });
  };

  it('with rows, draws a press over its plot', () => {
    drawLaidOut(make([{ name: 'Jan', total: 4 }]));
    expect(screen.queryAllByTestId(/-press$/)).toHaveLength(1);
  });

  it('with none, draws no press there, which would take the touch, and a hold opens the hint', () => {
    drawLaidOut(make([]));
    expect(screen.queryAllByTestId(/-press$/)).toHaveLength(0);
    press(screen.getByTestId('tip-trigger'), 600);
    expect(bubble()).toBe(HINT);
  });
});

describe.each([
  ['a busy ToggleGroup', true],
  ['a live ToggleGroup', false],
])('%s', (_name, busy) => {
  const group = (onChange: () => void) => <ToggleGroup busy={busy} options={[{ value: 'd', label: 'Dia' }]} value="d" onChange={onChange} />;

  it('opens the hint on a hold of an option, which changes nothing', () => {
    const onChange = vi.fn();
    draw(group(onChange));
    press(screen.getByText('Dia'), 600);
    expect(bubble()).toBe(HINT);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('presses an option on a short press as it did', () => {
    const onChange = vi.fn();
    draw(group(onChange));
    press(screen.getByText('Dia'), 50);
    expect(onChange).toHaveBeenCalledTimes(busy ? 0 : 1);
    expect(bubble()).toBeUndefined();
  });
});
