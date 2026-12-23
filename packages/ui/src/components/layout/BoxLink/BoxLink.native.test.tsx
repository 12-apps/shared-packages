import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Linking, Platform, type GestureResponderEvent, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxLink, type BoxLinkProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import type { NavigateFunction, NavigationBinding } from '../../navigation/Link/Link.base';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import { BoxButton } from '../BoxButton/index.native';

const navigate = vi.fn();
const BINDING: NavigationBinding = {
  useNavigate: () => navigate as NavigateFunction,
  useLocation: () => ({ pathname: '/orders', search: '?tab=open', hash: '' }),
  useParams: () => ({}),
};
const inApp = (node: React.ReactNode) => render(<NavigationProvider binding={BINDING}>{node}</NavigationProvider>);

const realOs = Platform.OS;
const onPlatform = (os: typeof Platform.OS): void => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
};
const openOnDevice = () => vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
let openURL: ReturnType<typeof openOnDevice>;

beforeEach(() => {
  openURL = openOnDevice();
});

afterEach(() => {
  onPlatform(realOs);
  navigate.mockClear();
  vi.restoreAllMocks();
});

const link = (): HTMLElement => screen.getByRole('link');
/** Clicks, and says whether the browser was left to follow the anchor. */
const follow = (init: MouseEventInit = {}, el: HTMLElement = link()): boolean => {
  const clicked = createEvent.click(el, { button: 0, ...init });
  const followed: boolean[] = [];
  const stay = (each: Event): void => {
    followed.push(!each.defaultPrevented);
    each.preventDefault();
  };
  // A pressable stops the event at React's root, so it is read there, after React.
  const root = el.closest('body > div');
  root?.addEventListener('click', stay);
  fireEvent(el, clicked);
  root?.removeEventListener('click', stay);
  return followed.includes(true);
};

describe('BoxLink (native) to a screen', () => {
  it('is a link laid out by the box props, with no look of its own', () => {
    inApp(
      <>
        <BoxLink to="/config" aria-label="Settings" direction="row" p={1} bordered="top" dataTestId="l">x</BoxLink>
        <BoxLink to="/config" dataTestId="bare" />
      </>,
    );
    expect(screen.getByRole('link', { name: 'Settings' })).toBe(screen.getByTestId('l'));
    expect(screen.getByTestId('l')).toHaveStyle({ flexDirection: 'row', paddingTop: '8px', borderTopWidth: '1px' });
    expect(screen.getByTestId('bare')).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0)', paddingTop: '0px', opacity: '' });
  });

  it.each(['ios', 'android', 'web'] as const)('hands a press to the navigator with replace and state, on %s', (os) => {
    onPlatform(os);
    inApp(<BoxLink to={{ pathname: '/config', search: 'a=1' }} replace state={{ from: 'board' }}>Go</BoxLink>);
    expect(follow()).toBe(false);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/config?a=1', { replace: true, state: { from: 'board' } });
  });

  it.each([
    ['/config', false],
    ['/orders?tab=open', true],
    [{ search: 'tab=open' }, true],
    ['/orders', false],
  ] as const)('to %o, replaces the entry: %s', (to, replace) => {
    inApp(<BoxLink to={to}>Go</BoxLink>);
    follow();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(expect.any(String), { replace, state: undefined });
  });

  it('runs both handlers before the move, and either may stop it', () => {
    const order: string[] = [];
    const note = (name: string): void => void order.push(`${name}, moves so far: ${navigate.mock.calls.length}`);
    inApp(
      <>
        <BoxLink to="/config" testID="both" onClick={() => note('click')} onPress={() => note('press')} />
        <BoxLink to="/config" testID="stopped" onClick={(event) => event.preventDefault()} />
      </>,
    );
    follow({}, screen.getByTestId('both'));
    expect(order).toEqual(['click, moves so far: 0', 'press, moves so far: 0']);
    expect(navigate).toHaveBeenCalledTimes(1);
    follow({}, screen.getByTestId('stopped'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }])('leaves %o to the browser under react-native-web', (init) => {
    inApp(<BoxLink to="/config">Go</BoxLink>);
    expect(follow(init)).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('is a real anchor under react-native-web, whose other target is the browser\'s', () => {
    inApp(<BoxLink to="/config" target="_blank" rel="noopener">Go</BoxLink>);
    expect(link().tagName).toBe('A');
    expect(link()).toHaveAttribute('href', '/config');
    expect(link()).toHaveAttribute('target', '_blank');
    expect(link()).toHaveAttribute('rel', 'noopener');
    expect(follow()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('moves on a device whatever its target, where there are no tabs', () => {
    onPlatform('ios');
    inApp(<BoxLink to="/config" target="_blank">Go</BoxLink>);
    expect(link()).not.toHaveAttribute('href');
    follow();
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it.each(['https://other.example', 'javascript:alert(1)', '//other.example', { pathname: '//other.example' }])('is inert for %o', (to) => {
    const onClick = vi.fn();
    inApp(<BoxLink to={to} onClick={onClick}>Go</BoxLink>);
    expect(link()).not.toHaveAttribute('href');
    follow();
    expect(onClick).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("throws the port's error with no provider", () => {
    const silent = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<BoxLink to="/x">Go</BoxLink>)).toThrow(/@12-apps\/ui navigation: \w+ needs a <NavigationProvider/);
    silent.mockRestore();
  });

  it('takes the focus, and is disabled and points nowhere while inert', async () => {
    inApp(
      <>
        <BoxLink to="/config" testID="on">Go</BoxLink>
        <BoxLink to="/config" testID="off" inert>Go</BoxLink>
      </>,
    );
    const on = screen.getByTestId('on');
    // Through the prototype inside `act`: the flakiness lint flags `.focus()`.
    act(() => HTMLElement.prototype.focus.call(on));
    await waitFor(() => expect(on).toHaveFocus());
    expect(screen.getByTestId('off')).not.toHaveAttribute('href');
    expect(screen.getByTestId('off')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByTestId('off'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not move when a control inside it is pressed', () => {
    const onClick = vi.fn();
    inApp(
      <BoxLink to="/config">
        <BoxButton onClick={onClick} aria-label="Remove" />
      </BoxLink>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('BoxLink (native) with an href', () => {
  it.each(['ios', 'android'] as const)('hands the address to the OS with no provider, on %s', (os) => {
    onPlatform(os);
    const onClick = vi.fn();
    render(<BoxLink href="https://example.com/help" onClick={onClick}>Help</BoxLink>);
    follow();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(openURL).toHaveBeenCalledExactlyOnceWith('https://example.com/help');
  });

  it('swallows an address the OS refuses, and opens nothing when the click was prevented', async () => {
    onPlatform('ios');
    const refused = Promise.reject(new Error('No activity found'));
    const caught = vi.spyOn(refused, 'catch');
    const opened = vi.spyOn(Linking, 'openURL').mockReturnValueOnce(refused);
    render(
      <>
        <BoxLink href="/help" testID="refused" />
        <BoxLink href="/help" testID="stopped" onClick={(event) => event.preventDefault()} />
      </>,
    );
    fireEvent.click(screen.getByTestId('refused'));
    expect(caught).toHaveBeenCalledTimes(1);
    await expect(caught.mock.results[0]?.value).resolves.toBeUndefined();
    fireEvent.click(screen.getByTestId('stopped'));
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it.each(['ios', 'android', 'web'] as const)('runs both handlers and goes nowhere with an href of undefined, on %s', (os) => {
    onPlatform(os);
    const onClick = vi.fn();
    const onPress = vi.fn();
    render(
      <>
        <BoxLink href={undefined} testID="on" onClick={onClick} onPress={onPress}>Help</BoxLink>
        <BoxLink href={undefined} testID="off" inert onClick={onClick} onPress={onPress}>Help</BoxLink>
      </>,
    );
    const on = screen.getByTestId('on');
    expect(on).toHaveAttribute('role', 'link');
    expect(on).not.toHaveAttribute('href');
    expect(on).not.toHaveAttribute('aria-disabled');
    follow({}, on);
    expect([onClick, onPress].map((each) => each.mock.calls.length)).toEqual([1, 1]);
    fireEvent.click(screen.getByTestId('off'));
    expect([onClick, onPress].map((each) => each.mock.calls.length)).toEqual([1, 1]);
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each([
    ['web', '-1'],
    ['ios', '0'],
    ['android', '0'],
  ] as const)('is a tab stop with no address on a device alone: tabindex on %s is %s', (os, tabIndex) => {
    onPlatform(os);
    render(
      <>
        <BoxLink href={undefined} testID="absent">Help</BoxLink>
        <BoxLink href="/help" testID="real">Help</BoxLink>
      </>,
    );
    expect(screen.getByTestId('absent')).toHaveAttribute('tabindex', tabIndex);
    expect(screen.getByTestId('real')).toHaveAttribute('tabindex', '0');
  });

  it('is an anchor the browser follows under react-native-web', () => {
    render(<BoxLink href="/help">Help</BoxLink>);
    expect(link()).toHaveAttribute('href', '/help');
    expect(follow()).toBe(true);
    expect(openURL).not.toHaveBeenCalled();
  });
});

describe('BoxLink (native), the pressable', () => {
  it.each(['light', 'dark'] as const)("writes bare text in the theme's ink, in %s", (mode) => {
    const theme = createUiTheme({ mode });
    render(
      <UiProvider theme={theme}>
        <BoxLink href="/help">Help</BoxLink>
        <span data-testid="ink" style={{ color: theme.palette.text.primary }} />
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByText('Help')).color).toBe(getComputedStyle(screen.getByTestId('ink')).color);
  });

  it('underlines its bare text for `always` alone, as a device has no hover', () => {
    render(
      <>
        <BoxLink href="/a">Left out</BoxLink>
        <BoxLink href="/a" underline="none">None</BoxLink>
        <BoxLink href="/a" underline="hover">Hover</BoxLink>
        <BoxLink href="/a" underline="always">Always</BoxLink>
      </>,
    );
    const line = (text: string): string => screen.getByText(text).style.textDecoration;
    expect(['Left out', 'None', 'Hover', 'Always'].map(line)).toEqual(['none', 'none', 'none', 'underline']);
  });

  it('types the shapes a shared screen writes', () => {
    const nodes = [
      <BoxLink
        to={{ search: 'a=1' }}
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<View | null>();
        }}
        onClick={(event) => {
          expectTypeOf(event).toEqualTypeOf<GestureResponderEvent>();
        }}
      />,
      <BoxLink href="/x" target="_blank" rel="noopener" onPress={(event) => event.preventDefault()} />,
      // @ts-expect-error a value `underline` does not have
      <BoxLink href="/x" underline={true} />,
      // @ts-expect-error `to` or `href`, never both
      <BoxLink to="/x" href="/x" />,
      // @ts-expect-error one of the two is needed
      <BoxLink />,
      // @ts-expect-error a plain address has no history state
      <BoxLink href="/x" state={{ a: 1 }} />,
      // @ts-expect-error `sx` is the web's
      <BoxLink to="/x" sx={{ p: 1 }} />,
      // @ts-expect-error a pressable is no scroller
      <BoxLink to="/x" scroll="y" />,
      // @ts-expect-error a pressable lays out no grid
      <BoxLink to="/x" columns={2} />,
    ];
    expect(nodes).toHaveLength(9);
    expectTypeOf<BoxLinkProps>().toExtend<React.ComponentProps<typeof BoxLink>>();
  });
});
