import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Keyboard, Platform, type KeyboardEvent } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  InverseTheme,
  signalOnInverse,
  ToastCard,
  ToastFrame,
  ToastLane,
  ToastLayer,
  ToastNote,
  ToastSlot,
  ToastSlotContent,
  ToastSurface,
  type ToastCardProps,
  type ToastSlotHandle,
} from './index.native';
import * as entry from './index.native';
import { inverseUiTheme } from './toast-inverse.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { getContrastRatio, rgbValues } from '../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { PortalRoot } from '../../utility/Portal/PortalHost.native';
import { createPortalStore } from '../../utility/Portal/portal-store.native';
import { PortalHost } from '../../utility/Portal/index.native';
import { exactRatio } from '../../form/Button/Button.hover';
import { Button } from '../../form/Button/index.native';
import { Text } from '../../typography/Text/index.native';
import { HOSTED_TOAST_LAYER, TOAST_LAYER } from '../toast-host/toast-host.layer.native';

const noop = (): void => undefined;
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
const byId = (id: string): HTMLElement => screen.getByTestId(id);
/** The overlay a column stands in: column, edges, layer. */
const layerOf = (id: string): HTMLElement => byId(id).parentElement?.parentElement as HTMLElement;
const edgesOf = (id: string): CSSStyleDeclaration => styleOf(byId(id).parentElement as HTMLElement);
const inks = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

const themed = (theme: UiTheme, node: React.ReactNode): React.JSX.Element => (
  <UiThemeContext.Provider value={theme}>{node}</UiThemeContext.Provider>
);

const card = (over: Partial<ToastCardProps> = {}): React.JSX.Element => (
  <ToastCard message="Salvo" severity="neutral" actions={[]} dismissible dismissLabel="Fechar aviso" onAction={noop} onClose={noop} {...over} />
);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ToastLayer (native)', () => {
  const insets = { top: 47, right: 12, bottom: 34, left: 10 };
  const inInsets = (node: React.ReactNode): React.JSX.Element => (
    <SafeAreaInsetsContext.Provider value={insets}>{node}</SafeAreaInsetsContext.Provider>
  );

  it('spans the screen at the top, 12 dp clear of the safe area on every side', () => {
    render(inInsets(<ToastLayer testId="column" />));
    const { top, bottom, paddingTop, paddingRight, paddingBottom, paddingLeft } = edgesOf('column');
    expect([top, bottom]).toEqual(['0px', '0px']);
    expect([paddingTop, paddingRight, paddingBottom, paddingLeft]).toEqual(['59px', '24px', '46px', '22px']);
    expect(styleOf(byId('column')).maxWidth).toBe('600px');
  });

  it.each(['top', 'bottom'] as const)('stands in the centre of a screen wider than it is, at the %s', (edge) => {
    render(<ToastLayer edge={edge} testId="column" />);
    expect(edgesOf('column').alignItems).toBe('center');
  });

  it('stands at the bottom as tall as its content, above the bar the offset names', () => {
    render(inInsets(<ToastLayer edge="bottom" offset={56} testId="lane" />));
    expect(edgesOf('lane').top).not.toBe('0px');
    expect(edgesOf('lane').paddingBottom).toBe('102px');
  });

  it('fills the screen at the top whatever the offset, and only there', () => {
    render(inInsets(<><ToastLayer offset={56} testId="column" /><ToastLayer edge="bottom" testId="lane" /></>));
    expect(edgesOf('column').paddingBottom).toBe('46px');
    expect(styleOf(byId('column')).flexGrow).toBe('1');
    expect(styleOf(byId('lane')).flexGrow).not.toBe('1');
  });

  it.each(['top', 'bottom'] as const)('lets every touch through but the card itself, at the %s', (edge) => {
    render(<ToastLayer edge={edge} testId="column"><ToastLane><ToastFrame onPause={noop} onResume={noop}>{card()}</ToastFrame></ToastLane></ToastLayer>);
    // react-native-web writes `box-none` as a class whose rule is `pointer-events: none`.
    let node: HTMLElement | null = byId('toast');
    expect(styleOf(node).pointerEvents).toBe('auto');
    while ((node = node.parentElement) && node !== layerOf('column').parentElement) {
      expect(styleOf(node).pointerEvents).toBe('none');
    }
  });

  it('is drawn where it is written with no PortalHost, without a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop);
    const { container } = render(<ToastLayer testId="column" />);
    expect(container.contains(byId('column'))).toBe(true);
    expect(styleOf(layerOf('column')).zIndex).toBe(String(TOAST_LAYER.zIndex));
    expect(warn).not.toHaveBeenCalled();
  });

  it('goes to the PortalHost of the app, over every sheet it draws', () => {
    render(<PortalHost><Text dataTestId="app">Tela</Text><ToastLayer testId="column" /></PortalHost>);
    expect(byId('portal-host-layer').contains(byId('column'))).toBe(true);
    expect(byId('portal-host-layer').contains(byId('app'))).toBe(false);
    expect(styleOf(layerOf('column')).zIndex).toBe(String(TOAST_LAYER.zIndex));
  });

  it('takes the toasts own level in the host of a modal', () => {
    render(<PortalRoot store={createPortalStore({ ofModal: true })}><ToastLayer testId="column" /></PortalRoot>);
    expect(styleOf(layerOf('column')).zIndex).toBe(String(HOSTED_TOAST_LAYER.zIndex));
  });

  describe('with the keyboard open', () => {
    const heard: Partial<Record<string, (event: KeyboardEvent) => void>> = {};
    const layout: { notify?: ResizeObserverCallback } = {};
    beforeEach(() => {
      vi.stubGlobal('ResizeObserver', class {
        constructor(notify: ResizeObserverCallback) { layout.notify = notify; }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      });
      vi.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, hear: (event: KeyboardEvent) => void) => {
        heard[name] = hear;
        return { remove: noop };
      }) as unknown as typeof Keyboard.addListener);
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    const open = async (id: string, screenY: number): Promise<void> => {
      const layer = layerOf(id);
      Object.defineProperty(layer, 'offsetWidth', { configurable: true, value: 390 });
      Object.defineProperty(layer, 'offsetHeight', { configurable: true, value: 800 });
      layer.getBoundingClientRect = () => new DOMRect(0, 0, 390, 800);
      act(() => {
        layout.notify?.([{ target: layer } as unknown as ResizeObserverEntry], {} as ResizeObserver);
        heard.keyboardDidShow?.({ endCoordinates: { screenY } } as KeyboardEvent);
      });
      await act(async () => {
        await vi.runAllTimersAsync();
      });
    };

    it('the lane clears the keyboard, which covers the bar', async () => {
      render(inInsets(<ToastLayer edge="bottom" offset={56} testId="lane" />));
      await open('lane', 500);
      expect(edgesOf('lane').paddingBottom).toBe('312px');
    });

    it('a keyboard lower than the bar moves nothing', async () => {
      render(inInsets(<ToastLayer edge="bottom" offset={56} testId="lane" />));
      await open('lane', 760);
      expect(edgesOf('lane').paddingBottom).toBe('102px');
    });
  });
});

describe('ToastSlot (native)', () => {
  const Host = ({ children, theme = createUiTheme() }: { children: React.ReactNode; theme?: UiTheme }): React.JSX.Element => {
    const [slot, setSlot] = React.useState<ToastSlotHandle | null>(null);
    return (
      <>
        {slot && themed(theme, <ToastSlotContent into={slot}>{children}</ToastSlotContent>)}
        <ToastLayer testId="column"><ToastSlot onReady={setSlot} testId="slot" /></ToastLayer>
      </>
    );
  };

  it('draws what is written elsewhere, live, and lets it go', () => {
    const { rerender } = render(<Host><Text>Um</Text></Host>);
    expect(byId('slot').textContent).toBe('Um');
    rerender(<Host><Text>Dois</Text></Host>);
    expect(byId('slot').textContent).toBe('Dois');
    rerender(<Host>{null}</Host>);
    expect(byId('slot').textContent).toBe('');
  });

  it('keeps the theme of where it is written', () => {
    const night = createUiTheme({ mode: 'dark' });
    const Mode = (): React.JSX.Element => <Text>{useUiTheme().mode}</Text>;
    render(<Host theme={night}><Mode /></Host>);
    expect(byId('slot').textContent).toBe('dark');
  });

  it('lets a touch beside what is in it through', () => {
    render(<Host><Text>Um</Text></Host>);
    expect(styleOf(byId('slot')).pointerEvents).toBe('none');
  });

  it('gives up its handle when it goes', () => {
    const onReady = vi.fn();
    const { unmount } = render(<ToastSlot onReady={onReady} />);
    expect(onReady).toHaveBeenCalledTimes(1);
    unmount();
    expect(onReady).toHaveBeenLastCalledWith(null);
  });
});

describe('ToastFrame (native)', () => {
  it.each([
    ['a finger', 'touchStart', 'touchEnd'],
    ['a cancelled touch', 'touchStart', 'touchCancel'],
    ['a pointer', 'pointerEnter', 'pointerLeave'],
    ['the focus', 'focus', 'blur'],
  ] as const)('pauses under %s and resumes after it', (_what, start, end) => {
    const onPause = vi.fn();
    const onResume = vi.fn();
    render(<ToastFrame role="status" onPause={onPause} onResume={onResume}><Text>Salvo</Text></ToastFrame>);
    const frame = screen.getByRole('status');
    const touch = { identifier: 1, target: frame, pageX: 5, pageY: 5, force: 1 };
    fireEvent[start](frame, { touches: [touch], changedTouches: [touch], targetTouches: [touch] });
    expect([onPause.mock.calls.length, onResume.mock.calls.length]).toEqual([1, 0]);
    fireEvent[end](frame, { touches: [], changedTouches: [touch], targetTouches: [] });
    expect([onPause.mock.calls.length, onResume.mock.calls.length]).toEqual([1, 1]);
  });

  it.each([
    [undefined, undefined, 'polite'],
    ['status', 'polite', 'polite'],
    ['alert', undefined, 'assertive'],
    ['alert', 'assertive', 'assertive'],
    ['status', 'assertive', 'assertive'],
  ] as const)('role %s and live %s are a %s region', (role, live, expected) => {
    const { container } = render(<ToastFrame role={role} live={live} onPause={noop} onResume={noop}><Text>Salvo</Text></ToastFrame>);
    expect(container.querySelector('[aria-live]')?.getAttribute('aria-live')).toBe(expected);
  });
});

describe('announcements on iOS', () => {
  const speak = (): ReturnType<typeof vi.fn> => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const spoken = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: spoken });
    return spoken;
  };
  afterEach(() => {
    Reflect.deleteProperty(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  });

  it('speaks the lead and the sentence, waiting its turn', () => {
    const spoken = speak();
    render(<ToastFrame onPause={noop} onResume={noop}>{card({ title: 'Mesa 4', message: <>Conta <Text>paga</Text></> })}</ToastFrame>);
    expect(spoken.mock.calls).toEqual([['Mesa 4. Conta paga', { queue: true }]]);
  });

  it('interrupts for an alert, and speaks the queue line', () => {
    const spoken = speak();
    render(<><ToastFrame role="alert" onPause={noop} onResume={noop}>{card()}</ToastFrame><ToastNote>+2 avisos</ToastNote></>);
    expect(spoken.mock.calls).toEqual([['Salvo', { queue: false }], ['+2 avisos', { queue: true }]]);
  });
});

describe('ToastCard (native)', () => {
  it('writes the lead before the sentence', () => {
    render(card({ title: 'Mesa 4' }));
    expect(byId('toast-message').textContent).toBe('Mesa 4 · Salvo');
  });

  it('answers its actions and its close button, by name', () => {
    const onAction = vi.fn();
    const onClose = vi.fn();
    const undo = { label: 'Desfazer' };
    render(card({ actions: [undo, { label: 'Ver', testId: 'see', disabled: true }], onAction, onClose }));
    fireEvent.click(byId('toast-action'));
    expect(onAction).toHaveBeenCalledWith(undo);
    fireEvent.click(byId('see'));
    expect(onAction).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('has no button when there is nothing to press', () => {
    render(card({ dismissible: false }));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('has its actions alone when it cannot be closed', () => {
    render(card({ actions: [{ label: 'Desfazer' }], dismissible: false }));
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Desfazer']);
  });

  it.each([['compact', '18'], ['normal', '20'], ['comfortable', '22']] as const)('scales its glyph with the type at %s', (density, size) => {
    const { container } = render(themed(createUiTheme({ density }), card({ severity: 'error', dismissible: false })));
    expect(container.querySelector('svg')?.getAttribute('width')).toBe(size);
  });

  it.each(['compact', 'normal', 'comfortable'] as const)('keeps its buttons 40 dp at %s: a finger does not shrink with the text', (density) => {
    render(themed(createUiTheme({ density }), card({ actions: [{ label: 'Desfazer' }] })));
    expect(parseFloat(styleOf(byId('toast-action')).minHeight)).toBeGreaterThanOrEqual(40);
    expect([styleOf(byId('toast-close')).width, styleOf(byId('toast-close')).height]).toEqual(['40px', '40px']);
  });

  it('draws the spinner while it loads, and a glyph for a signal', () => {
    const { rerender, container } = render(card({ severity: 'loading', dismissible: false }));
    expect(byId('toast-spinner')).toBeTruthy();
    rerender(card({ severity: 'error', dismissible: false }));
    expect(screen.queryAllByTestId('toast-spinner')).toHaveLength(0);
    expect(container.querySelectorAll('path').length).toBeGreaterThan(0);
    // A long sentence does not squeeze the glyph.
    expect(styleOf(container.querySelector('svg')?.parentElement as HTMLElement).flexShrink).toBe('0');
  });

  it('is announced by its own layer once it stands, fully opaque', async () => {
    vi.useFakeTimers();
    render(card());
    expect(styleOf(byId('toast')).opacity).toBe('0');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(styleOf(byId('toast')).opacity).toBe('1');
    vi.useRealTimers();
  });

  it('stands still from the start for a person who asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    vi.useFakeTimers();
    render(card());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(styleOf(byId('toast')).opacity).toBe('1');
    vi.useRealTimers();
  });
});

describe('the inverse surface (native)', () => {
  const LABEL_VARIANTS = ['ghost', 'text', 'outline'] as const;
  const COLORS = ['primary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

  it.each(['light', 'dark'] as const)('turns the palette over on a %s screen, and every label on it reads at AA', (mode) => {
    const theme = createUiTheme({ mode });
    const turned = inverseUiTheme(theme);
    const ground = turned.palette.background.paper;
    expect([turned.mode, turned.palette.mode]).toEqual(mode === 'dark' ? ['light', 'light'] : ['dark', 'dark']);
    render(themed(theme, (
      <ToastSurface testId="surface">
        {LABEL_VARIANTS.flatMap((variant) => COLORS.map((color) => <Button key={`${variant}-${color}`} variant={variant} color={color}>{`${variant}-${color}`}</Button>))}
        <Text>Recibo</Text>
      </ToastSurface>
    )));
    expect(styleOf(byId('surface')).backgroundColor).toBe(inks(ground));
    const drawn = [...LABEL_VARIANTS.flatMap((variant) => COLORS.map((color) => `${variant}-${color}`)), 'Recibo'];
    drawn.forEach((label) => expect(getContrastRatio(styleOf(screen.getByText(label)).color, ground)).toBeGreaterThanOrEqual(4.5));
  });

  it.each([
    ['start', 'flex-start'],
    ['center', 'center'],
    ['end', 'flex-end'],
    ['stretch', 'stretch'],
    ['baseline', 'baseline'],
  ] as const)('puts a surface that asks for %s at %s', (alignSelf, drawn) => {
    render(<ToastSurface testId="surface" alignSelf={alignSelf}><Text>Recibo</Text></ToastSurface>);
    expect(styleOf(byId('surface')).alignSelf).toBe(drawn);
  });

  it('hands a host no style to spread, and takes none', () => {
    ['TOAST_VIEWPORT_SX', 'inverseColors', 'inverseTheme', 'toastSurfaceSx'].forEach((handle) => expect(Object.keys(entry)).not.toContain(handle));
    render(
      <>
        <ToastSurface testId="plain"><Text>Recibo</Text></ToastSurface>
        {/* @ts-expect-error a surface has no `style` */}
        <ToastSurface testId="styled" style={{ padding: 7 }}><Text>Recibo</Text></ToastSurface>
      </>,
    );
    expect(styleOf(byId('styled')).padding).toBe(styleOf(byId('plain')).padding);
  });

  it('writes nothing for a surface that asks for no place', () => {
    render(<ToastSurface testId="surface"><Text>Recibo</Text></ToastSurface>);
    expect(styleOf(byId('surface')).alignSelf).toBe('');
  });

  it('leaves a button outside the card in its own colour', () => {
    const theme = createUiTheme();
    expect(theme.palette.labelInk).toBeUndefined();
    render(<><Button variant="ghost" color="primary">Fora</Button><InverseTheme><Button variant="ghost" color="primary">Dentro</Button></InverseTheme></>);
    expect(styleOf(screen.getByText('Fora')).color).not.toBe(styleOf(screen.getByText('Dentro')).color);
  });

  it.each(['light', 'dark'] as const)('marks every kind at 3:1 or more on the card of a %s screen', (mode) => {
    const turned = inverseUiTheme(createUiTheme({ mode }));
    const ground = rgbValues(turned.palette.background.paper);
    (['success', 'info', 'warning', 'error'] as const).forEach((kind) => {
      expect(exactRatio(rgbValues(signalOnInverse(turned, kind)), ground), kind).toBeGreaterThanOrEqual(3);
    });
  });

  it('takes the light step of a signal on a dark card, the dark one on a light card', () => {
    const theme = createUiTheme();
    expect(signalOnInverse(inverseUiTheme(theme), 'error')).toBe(theme.palette.danger.light);
    expect(signalOnInverse(theme, 'success')).toBe(theme.palette.success.dark);
  });
});
