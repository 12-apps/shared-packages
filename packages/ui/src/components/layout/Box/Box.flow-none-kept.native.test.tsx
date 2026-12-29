import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { BoxButton } from '../BoxButton/BoxButton.native';
import { Button } from '../../form/Button/Button.native';
import { Stack } from '../Stack/Stack.native';

/** `flow="none"`, native: no look, and still all that acts on the children or speaks to assistive technology. */

const child = <Text testID="child">One</Text>;
/** The view right round a child: the one a phone keeps, since it draws none for `display: contents`. */
const around = (id = 'child'): HTMLElement => screen.getByTestId(id).parentElement as HTMLElement;

afterEach(() => vi.restoreAllMocks());

describe('Box (native) flow="none": what shuts its children off', () => {
  it.each([
    ['inert', { inert: true }],
    ['pointerEvents', { pointerEvents: 'none' as const }],
    ['pointerEvents in the style', { style: { pointerEvents: 'none' as const } }],
  ])('%s takes the touches away from each child', (_name, props) => {
    render(<Box flow="none" {...props}>{child}<Text testID="two">Two</Text></Box>);
    // A phone draws no view for the box, so nothing may come down from it: the child's own view has to say it.
    (around().parentElement as HTMLElement).style.pointerEvents = 'auto';
    for (const id of ['child', 'two']) {
      expect(getComputedStyle(around(id)).pointerEvents).toBe('none');
      expect(getComputedStyle(around(id)).display).toBe('flex');
    }
    expect(around()).not.toBe(around('two'));
  });

  it.each([
    ['inert', { inert: true }],
    ['aria-hidden', { 'aria-hidden': true }],
  ])('%s takes each child from the screen reader', (_name, props) => {
    render(<Box flow="none" {...props}><Button dataTestId="child">Pay</Button></Box>);
    expect(around().getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(around()).display).toBe('flex');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- hidden at render: absence is the assertion, and render is synchronous.
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['alone', {}],
    ['with a below', { below: { width: 600, hidden: true as const } }],
  ])('a control inside inert %s takes no press', (_name, props) => {
    const onPress = vi.fn();
    // A pointer reaches an element only where `pointer-events` lets it, which a dispatched click does not check.
    const press = (): void => {
      const target = screen.getByTestId('child');
      if (getComputedStyle(target).pointerEvents !== 'none') fireEvent.click(target);
    };
    const at = (inert: boolean): React.ReactElement => <Box flow="none" inert={inert} {...props}><BoxButton aria-label="Pay" onPress={onPress}>{child}</BoxButton></Box>;
    const { rerender } = render(at(true));
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- hidden at render: absence is the assertion, and render is synchronous.
    expect(screen.queryByRole('button')).toBeNull();
    press();
    expect(onPress).not.toHaveBeenCalled();
    rerender(at(false));
    expect(screen.getByRole('button', { name: 'Pay' })).toBeTruthy();
    press();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('inert draws no dim, as the web draws none with no box', () => {
    render(<Box flow="none" inert>{child}</Box>);
    expect(getComputedStyle(around()).opacity).not.toBe('0.38');
  });

  it('inert turned on and off never mounts the children again', () => {
    const mounts: string[] = [];
    function Counted(): React.ReactElement {
      React.useEffect(() => { mounts.push('mounted'); }, []);
      return child;
    }
    const { rerender } = render(<Box flow="none" inert={false}><Counted /></Box>);
    expect(getComputedStyle(around()).pointerEvents).not.toBe('none');
    rerender(<Box flow="none" inert><Counted /></Box>);
    expect(getComputedStyle(around()).pointerEvents).toBe('none');
    expect(mounts).toEqual(['mounted']);
  });

  it('an absolute child is placed against the parent, not the view that shuts it', () => {
    render(<Box flow="none" inert>{child}</Box>);
    expect(getComputedStyle(around()).position).toBe('static');
  });

  it('inert holds in a grid and in a row', () => {
    render(
      <>
        <Box columns={2}><Stack flow="none" inert><Text testID="grid">A</Text></Stack></Box>
        <Box direction="row"><Box flow="none" inert><Button fullWidth dataTestId="row">Pay</Button></Box></Box>
      </>,
    );
    for (const id of ['grid', 'row']) expect(getComputedStyle(around(id)).pointerEvents).toBe('none');
    expect(getComputedStyle(screen.getByTestId('row')).flexGrow).not.toBe('1');
  });
});

describe('Box (native) flow="none": what it says of itself', () => {
  it.each([
    ['testID', { testID: 'said' }, 'data-testid', 'said'],
    ['dataTestId', { dataTestId: 'said' }, 'data-testid', 'said'],
    ['id', { id: 'said' }, 'id', 'said'],
    ['role', { role: 'group' as const }, 'role', 'group'],
    ['aria-label', { 'aria-label': 'said' }, 'aria-label', 'said'],
    ['aria-live', { 'aria-live': 'polite' as const }, 'aria-live', 'polite'],
    ['focusable', { focusable: true }, 'tabindex', '-1'],
  ])('%s stays on a view that lays nothing out', (_name, props, attribute, value) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<Box flow="none" {...props}>{child}</Box>);
    expect(around().getAttribute(attribute)).toBe(value);
    expect(getComputedStyle(around()).display).toBe('contents');
  });

  it('a heading stays one', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<Box flow="none" component="h2">{child}</Box>);
    expect(screen.getByRole('heading', { level: 2 })).toBe(around());
  });

  it('a press and a focus inside reach its handlers, in a grid too', () => {
    const onClick = vi.fn();
    const onFocus = vi.fn();
    const handlers = { onClick, onFocus } as object;
    render(<><Box flow="none" {...handlers}><Text testID="bare">One</Text></Box><Box columns={2}><Box flow="none" {...handlers}><Text testID="cell">Two</Text></Box></Box></>);
    for (const id of ['bare', 'cell']) {
      fireEvent.click(screen.getByTestId(id));
      // eslint-disable-next-line test-flakiness/no-focus-check -- the event a handler is given, not where the focus is.
      fireEvent.focus(screen.getByTestId(id));
    }
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(onFocus).toHaveBeenCalledTimes(2);
  });

  it('a ref is given its view', () => {
    const ref = React.createRef<never>();
    render(<Box flow="none" ref={ref}>{child}</Box>);
    expect(ref.current).toBe(around());
  });

  it('development says what a phone loses, and a production build does not', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'production');
    render(<Box flow="none" nativeID="said">{child}</Box>);
    expect(warn).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
    render(<Box flow="none" nativeID="said">{child}</Box>);
    expect(warn.mock.calls.flat().join()).toContain('`nativeID`');
  });

  it('look and layout props alone keep no view', () => {
    render(<Box dataTestId="parent"><Box flow="none" p={2} bg="paper" bordered direction="row" component="span">{child}</Box></Box>);
    expect(around()).toBe(screen.getByTestId('parent'));
  });
});
