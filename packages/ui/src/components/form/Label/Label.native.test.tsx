import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, Pressable, Text as RNText, TextInput, type View, type ViewStyle } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Label, type LabelProps } from './index.native';
import { LABEL_ALPHA } from './Label.metrics';
import { labelInk, type LabelLook } from './Label.styles.native';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { paintedOver } from '../../../tokens/hold-contrast';
import { roleWash } from '../../../tokens/role-paint';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { Chip } from '../../data-display/Chip/index.native';
import { Tooltip } from '../../data-display/Tooltip/index.native';
import { Dialog, DialogContent } from '../../feedback/Dialog/index.native';
import { Link, NavigationProvider, type NavigationBinding } from '../../navigation/Link/index.native';
import { Box } from '../../layout/Box/index.native';
import { Stack } from '../../layout/Stack/index.native';
import { Text } from '../../typography/Text/Text.native';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';
import { FormControl, FormField } from '../Form/index.native';
import { Input } from '../Input/Input.native';
import { NumberField } from '../NumberField/NumberField.native';

/** What the label's box was handed: react-native-web drops `accessible` before the DOM. */
const box = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const watched = (Real: unknown): React.ElementType => {
    const Watched = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      box.last = props;
      return createElement(Real as React.ElementType, { ...props, ref });
    });
    Watched.displayName = 'Watched';
    return Watched;
  };
  const Animated = { ...native.Animated, View: watched(native.Animated.View) };
  const Platform = { ...native.Platform, get OS() { return native.Platform.OS; } };
  return { ...native, Animated, Platform, Pressable: watched(native.Pressable) };
});

/** jsdom has no layout: what react-native-web observes, and the word to it that a box was laid out. */
const layout = vi.hoisted(() => {
  const observed = new Set<Element>();
  const pass: { notify?: ResizeObserverCallback } = {};
  globalThis.ResizeObserver = class {
    constructor(notify: ResizeObserverCallback) {
      pass.notify = notify;
    }
    observe(element: Element): void { observed.add(element); }
    unobserve(element: Element): void { observed.delete(element); }
    disconnect(): void { observed.clear(); }
  };
  return { observed, pass };
});

/** Lays a box out at a size, as a device's layout pass does: react-native-web reads it a tick later. */
async function layOut(element: Element, width: number, height = 24): Promise<void> {
  if (!layout.observed.has(element)) throw new Error('nothing listens to the layout of this box');
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  await act(async () => {
    layout.pass.notify!([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    // eslint-disable-next-line test-flakiness/no-unconditional-wait -- react-native-web measures in a timer, with no signal to wait on
    await new Promise((read) => { setTimeout(read, 0); });
  });
}

const theme = createUiTheme();
const dark = createUiTheme({ mode: 'dark' });
const LONG = 'Nome completo do responsável pelo recebimento da encomenda no endereço de entrega';

/** The ink a role states: a role without one is a broken fixture, not a colour to compare. */
function inkOf({ ink }: { ink?: string }): string {
  if (!ink) throw new Error('the role states no ink');
  return ink;
}

/** `rgb(...)` as the DOM writes the colour. */
function drawn(color: string): string {
  const probe = document.createElement('span');
  probe.style.color = color;
  return probe.style.color;
}

const label = (): HTMLElement => screen.getByTestId('label');
/** The unseen copy of the label, the plain box in it that is listened to, the one with the insets, as narrow as the label may be, and the pieces it holds, item by item. */
const unseen = (): HTMLElement => label().querySelector<HTMLElement>('[aria-hidden="true"]')!;
const heard = (): Element => unseen().firstElementChild!.firstElementChild!;
const narrowest = (): Element => heard().firstElementChild!;
const heldItems = (): Element[] => [...narrowest().firstElementChild!.children];
const measuredWords = (): string[] => heldItems().flatMap((item) => [...item.children].map((word) => word.textContent!));
/** The box round the drawn words: the first the label listens to, its mark and its icon aside. */
const drawnWords = (): Element =>
  [...label().children].find((part) => layout.observed.has(part) && !/^[*#]$/.test(part.textContent!))!;
/** The label laid out: its narrowest copy at `width`, with `insets` above and below, and its drawn words at `height`. */
const layOutWords = async (width: number, height = 24, insets = 0): Promise<void> => {
  await layOut(heard(), width, insets);
  await layOut(drawnWords(), width, height);
};
const binding: NavigationBinding = {
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};
const words = (text = 'CEP'): HTMLElement => screen.getByText(text);
const draw = (props: LabelProps = {}): ReturnType<typeof render> => render(<Label dataTestId="label" {...props}>{props.children ?? 'CEP'}</Label>);
/** A label and its field, joined the way a screen joins them. */
const joined = (props: LabelProps = {}, field: React.ReactNode = <Input id="cep" testID="cep" />): React.JSX.Element => (
  <FormControl>
    <Label htmlFor="cep" dataTestId="label" {...props}>{props.children ?? 'CEP'}</Label>
    {field}
  </FormControl>
);
const reducedMotion = (enabled: boolean): void => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled);
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Label (native): the field it names', () => {
  it('focuses its field when pressed', async () => {
    render(joined());
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByTestId('cep')).toHaveFocus());
  });

  it('focuses its own of two fields', async () => {
    render(joined({}, [<Input key="a" id="rua" testID="rua" />, <Input key="b" id="cep" testID="cep" />]));
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByTestId('cep')).toHaveFocus());
  });

  it('focuses a NumberField', async () => {
    render(joined({}, <NumberField id="cep" value={3} onChange={vi.fn()} testID="cep" />));
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByRole('spinbutton', { name: 'CEP' })).toHaveFocus());
  });

  it('leaves a disabled field alone, and still names it', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(joined({}, <Input id="cep" disabled testID="cep" />));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'CEP' })).toBeDisabled();
  });

  it.each([
    ['no htmlFor', { htmlFor: undefined }],
    ['an htmlFor that names nothing', { htmlFor: 'numero' }],
  ])('does nothing with %s, and is never a button', (_case, props) => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(joined(props));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId('cep')).not.toHaveAttribute('aria-label');
  });

  it('is a plain box, not a pressable one, with nothing to press for', () => {
    draw();
    expect(box.last.onPress).toBeUndefined();
    expect(label()).not.toHaveAttribute('tabindex');
    // jsdom drops `touch-action`: the class react-native-web writes it in.
    expect(label().className).not.toMatch(/touchAction/);
    cleanup();
    draw({ onClick: vi.fn() });
    expect(label().className).toMatch(/touchAction/);
  });

  it('leaves a touch to what is round it with nothing to press for, and takes it with a press', () => {
    const [around, own] = [vi.fn(), vi.fn()];
    const inRow = (props: LabelProps): React.JSX.Element => (
      <Pressable onPress={around}><Label dataTestId="label" {...props}>CEP</Label></Pressable>
    );
    const { rerender } = render(inRow({}));
    fireEvent.click(words());
    expect(around).toHaveBeenCalledTimes(1);
    rerender(inRow({ onClick: own }));
    fireEvent.click(words());
    expect([around.mock.calls.length, own.mock.calls.length]).toEqual([1, 1]);
    rerender(inRow({}));
    fireEvent.click(words());
    expect([around.mock.calls.length, own.mock.calls.length]).toEqual([2, 1]);
    expect(label()).not.toHaveAttribute('tabindex');
    expect(label()).not.toHaveAttribute('aria-disabled');
  });

  it('gives a Tooltip round it its long press, and closes the hint as soon as it is pressed again', () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<Tooltip title="Oito dígitos"><Label dataTestId="label" onClick={onClick}>CEP</Label></Tooltip>);
    const hint = (): HTMLElement | null => screen.queryByText('Oito dígitos');
    const down = (): boolean => fireEvent.mouseDown(words(), { button: 0 });
    act(() => { down(); vi.advanceTimersByTime(600); });
    expect(hint()).not.toBeNull();
    act(() => { fireEvent.mouseUp(words(), { button: 0 }); fireEvent.click(words()); });
    expect(onClick).not.toHaveBeenCalled();
    act(() => { down(); vi.advanceTimersByTime(300); });
    expect(hint()).toBeNull();
  });

  it('keeps what is typed in a field inside it, and its focus, when a press comes and goes', async () => {
    const around = (props: LabelProps): React.JSX.Element => <Label {...props}><TextInput testID="inside" /></Label>;
    const { rerender } = render(around({}));
    const field = screen.getByTestId<HTMLInputElement>('inside');
    act(() => HTMLElement.prototype.focus.call(field));
    fireEvent.change(field, { target: { value: '01310' } });
    for (const props of [{ onClick: vi.fn() }, {}]) {
      rerender(around(props));
      expect(screen.getByTestId('inside')).toBe(field);
      await waitFor(() => expect(field).toHaveFocus());
      expect(field.value).toBe('01310');
    }
  });

  it('is no button and no stop of the tab order when it can be pressed', () => {
    render(joined({ onClick: vi.fn() }));
    expect(label()).toHaveAttribute('tabindex', '-1');
    expect(label()).not.toHaveAttribute('role');
  });

  it('calls onClick, then onPress, then focuses the field', async () => {
    const order: string[] = [];
    render(
      joined(
        { onClick: () => order.push('onClick'), onPress: () => order.push('onPress') },
        <Input id="cep" testID="cep" onFocus={() => order.push('focus')} />,
      ),
    );
    fireEvent.click(label());
    await waitFor(() => expect(order).toEqual(['onClick', 'onPress', 'focus']));
  });

  it('does not focus the field when onClick prevents it', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(joined({ onClick: (event) => event.preventDefault() }));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
  });

  it('calls onClick when disabled, as the web does', () => {
    const onClick = vi.fn();
    draw({ disabled: true, onClick });
    fireEvent.click(label());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('meets a field mounted after it, renamed, and unmounted', async () => {
    const { rerender } = render(joined({}, null));
    rerender(joined());
    expect(screen.getByRole('textbox', { name: 'CEP' })).toBeInTheDocument();
    rerender(joined({ children: 'Código postal' }));
    expect(screen.getByRole('textbox', { name: 'Código postal' })).toBeInTheDocument();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    rerender(joined({}, <Input id="numero" testID="numero" />));
    fireEvent.click(label());
    expect(focus).not.toHaveBeenCalled();
    expect(screen.getByTestId('numero')).not.toHaveAttribute('aria-label');
    rerender(joined({ htmlFor: 'numero' }, <Input id="numero" testID="numero" />));
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'CEP' })).toHaveFocus());
  });

  it('takes its name away with it', () => {
    const { rerender } = render(joined());
    rerender(<FormControl>{null}<Input id="cep" testID="cep" /></FormControl>);
    expect(screen.getByTestId('cep')).not.toHaveAttribute('aria-label');
  });

  it.each<[string, LabelProps, string]>([
    ['its words', {}, 'CEP'],
    ['the mark after them', { required: true }, 'CEP *'],
    ['the mark before them', { required: true, asteriskPlacement: 'start' }, '* CEP'],
    ['an icon of text', { icon: '#', required: true }, '# CEP *'],
    ['an icon of text after them', { icon: '#', iconPosition: 'end', required: true }, 'CEP # *'],
    ['its own aria-label', { 'aria-label': 'Código postal', required: true }, 'Código postal'],
    ['its own accessibilityLabel', { accessibilityLabel: 'Código postal', required: true }, 'Código postal'],
    ['nothing of its helper or its spinner', { helperText: 'Só números', loading: true }, 'CEP'],
    ['a hidden label, with no mark drawn', { srOnly: true, required: true }, 'CEP'],
  ])('names the field with %s', (_case, props, name) => {
    render(joined(props));
    expect(screen.getByRole('textbox', { name })).toBe(screen.getByTestId('cep'));
  });

  it('gives no name, and no bare mark, when it cannot read its words', () => {
    const Words = (): React.JSX.Element => <>CEP</>;
    render(joined({ required: true, children: <Words /> }));
    expect(screen.getByTestId('cep')).not.toHaveAttribute('aria-label');
  });

  it('reaches a field inside a Dialog', async () => {
    render(
      <UiProvider>
        <Dialog open onClose={vi.fn()} aria-label="Endereço">
          <DialogContent>{joined()}</DialogContent>
        </Dialog>
      </UiProvider>,
    );
    fireEvent.click(await screen.findByTestId('label'));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'CEP' })).toHaveFocus());
  });

  it('reaches a field from inside a FormField', async () => {
    render(
      <FormField name="rua" dataTestId="field">
        <Label htmlFor="cep" dataTestId="label">CEP</Label>
        <Input id="cep" testID="cep" />
      </FormField>,
    );
    fireEvent.click(label());
    await waitFor(() => expect(screen.getByTestId('cep')).toHaveFocus());
  });
});

describe('Label (native): what a screen reader stops at', () => {
  it('is one stop for its words and mark', () => {
    draw({ required: true });
    expect(box.last.accessible).toBe(true);
  });

  it('is one stop when it can be pressed', () => {
    draw({ onClick: vi.fn() });
    expect(box.last.accessible).toBe(true);
  });

  it('leaves a link inside it a stop of its own', () => {
    const children = ['Aceito os ', <Link key="terms" to="/termos">termos</Link>];
    render(<NavigationProvider binding={binding}>{joined({ children })}</NavigationProvider>);
    expect(box.last.accessible).toBe(false);
    expect(screen.getByRole('link', { name: 'termos' })).toBeInTheDocument();
  });

  it('draws only the hidden words when srOnly', () => {
    draw({ srOnly: true, required: true, loading: true, icon: '#', helperText: 'Só números' });
    expect(label()).toHaveTextContent(/^CEP$/);
    expect(label()).toHaveStyle({ width: '1px', height: '1px', position: 'absolute' });
    expect(screen.queryAllByText('Só números')).toHaveLength(0);
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  });
});

describe('Label (native): how it is drawn', () => {
  it.each([
    ['xs', 12, 14.4, 2, 4],
    ['sm', 14, 18.2, 4, 6],
    ['md', 16, 24, 6, 8],
    ['lg', 18, 28.8, 8, 10],
    ['xl', 20, 34, 10, 12],
  ] as const)('draws %s at %i', (size, fontSize, lineHeight, vertical, horizontal) => {
    draw({ size });
    expect(words().style.fontSize).toBe(`${fontSize}px`);
    expect(Number.parseFloat(words().style.lineHeight)).toBeCloseTo(lineHeight);
    expect(label()).toHaveStyle({ paddingTop: `${vertical}px`, paddingLeft: `${horizontal}px` });
  });

  it('is md, regular, body ink and left-aligned by default, on no surface', () => {
    draw();
    expect(words().style).toMatchObject({ fontSize: '16px', fontWeight: '400', textAlign: 'left', textTransform: 'none' });
    expect(words().style.color).toBe(drawn(theme.palette.text.primary));
    expect(label().style.backgroundColor).toBe('');
    expect(label()).toHaveTextContent(/^CEP$/);
  });

  it.each([['light', '300'], ['regular', '400'], ['medium', '500'], ['semibold', '600'], ['bold', '700']] as const)(
    'writes %s at %s',
    (weight, fontWeight) => {
      draw({ weight });
      expect(words().style.fontWeight).toBe(fontWeight);
    },
  );

  it.each(['primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const)('writes %s in its ink', (color) => {
    draw({ color });
    expect(words().style.color).toBe(drawn(inkOf(theme.palette[color])));
  });

  it('takes its inks from the theme it is under', () => {
    render(<UiProvider theme={dark}><Label>CEP</Label></UiProvider>);
    expect(words().style.color).toBe(drawn(dark.palette.text.primary));
  });

  it('writes error over disabled over its colour', () => {
    const { rerender } = render(<Label error disabled color="success">CEP</Label>);
    expect(words().style.color).toBe(drawn(inkOf(theme.palette.danger)));
    rerender(<Label disabled color="success">CEP</Label>);
    expect(words().style.color).toBe(drawn(theme.palette.text.disabled));
  });

  it('draws the filled, outlined and glass surfaces in the web\'s strengths', () => {
    const { rerender } = draw({ variant: 'filled', color: 'success' });
    expect(label().style.backgroundColor).toBe(drawn(alpha(theme.palette.success.main, 0.1)));
    expect(label()).toHaveStyle({ borderTopLeftRadius: '4px' });
    rerender(<Label dataTestId="label" variant="outlined" color="success">CEP</Label>);
    expect(label().style.borderTopColor).toBe(drawn(alpha(theme.palette.success.main, 0.5)));
    expect(label()).toHaveStyle({ borderTopWidth: '1px' });
    rerender(<Label dataTestId="label" variant="glass">CEP</Label>);
    expect(label().style.backgroundColor).toBe(drawn(alpha(theme.palette.background.paper, 0.1)));
    expect(label().style.borderTopColor).toBe(drawn(alpha(theme.palette.divider, 0.2)));
  });

  it('has no padding when minimal', () => {
    draw({ variant: 'minimal' });
    expect(label()).toHaveStyle({ paddingTop: '0px', paddingLeft: '0px' });
  });

  it.each([4.5, 7])('holds the word of a filled label on its own tint, text at %s', (text) => {
    const look = { variant: 'filled', size: 'md', weight: 'medium', transform: 'none', align: 'left', error: false, disabled: false, glow: false, pulse: false } as const;
    for (const mode of ['light', 'dark'] as const) {
      const held = createUiTheme({ mode, contrast: { text }, palette: { primary: '#6366f1', secondary: '#8b5cf6' } });
      const { paper, default: page } = held.palette.background;
      for (const color of ['primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const) {
        const ink = labelInk(held, { ...look, color } satisfies LabelLook);
        for (const ground of paintedOver([roleWash(held.palette[color], LABEL_ALPHA.filled)], [paper, page])) {
          expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(text);
        }
      }
    }
  });

  it('writes a gradient, its mark too, in its first stop, neutral borrowing primary', () => {
    const { rerender } = render(<Label variant="gradient" required error>CEP</Label>);
    expect(words().style.color).toBe(drawn(inkOf(theme.palette.primary)));
    expect(words('*').style.color).toBe(drawn(inkOf(theme.palette.primary)));
    rerender(<Label variant="gradient" color="success">CEP</Label>);
    expect(words().style.color).toBe(drawn(inkOf(theme.palette.success)));
  });

  it('draws the mark, the icon and the spinner in the web\'s order', () => {
    const { rerender } = draw({ required: true, icon: '#', loading: true });
    expect(label()).toHaveTextContent(/^#CEP\*$/);
    expect(label().lastElementChild).toBe(screen.getByRole('progressbar'));
    expect(words('*').style.color).toBe(drawn(inkOf(theme.palette.danger)));
    rerender(<Label dataTestId="label" required icon="#" iconPosition="end" asteriskPlacement="start">CEP</Label>);
    expect(label()).toHaveTextContent(/^\*CEP#$/);
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  });

  it.each<[string, LabelProps, string]>([
    ['its error ink', { error: true }, inkOf(theme.palette.danger)],
    ['its colour', { color: 'success' }, inkOf(theme.palette.success)],
    ['its disabled ink', { disabled: true }, theme.palette.text.disabled],
    ['the first stop of its gradient', { variant: 'gradient', color: 'info' }, inkOf(theme.palette.info)],
    ['the body ink', {}, theme.palette.text.primary],
  ])('draws its icon in %s, one in a fragment too', (_case, props, ink) => {
    const icon = <><Icon name="Home" testID="home" /><Icon name="Close" color="primary" size={30} testID="own" /></>;
    draw({ ...props, icon });
    expect(screen.getByTestId('home')).toHaveAttribute('fill', ink);
    // One with a colour of its own keeps it, and its size.
    expect(screen.getByTestId('own')).toHaveAttribute('fill', theme.palette.primary.main);
    expect(screen.getByTestId('own')).toHaveAttribute('width', '30');
  });

  it('leaves an icon that is not the house one as it was given', () => {
    draw({ error: true, icon: <RNText testID="mine" style={{ color: 'rgb(1, 2, 3)' }}>!</RNText> });
    expect(screen.getByTestId('mine')).toHaveStyle({ color: 'rgb(1, 2, 3)' });
  });

  it('casts and aligns its words', () => {
    draw({ transform: 'uppercase', align: 'right' });
    expect(words()).toHaveStyle({ textTransform: 'uppercase', textAlign: 'right' });
  });

  it('glows in its own ink', () => {
    const { rerender } = draw({ glow: true, color: 'success' });
    // The theme's success ink at half its strength, as react-native-web writes it.
    expect(words().style.textShadow).toBe('0px 0px 10px rgba(46,125,50,0.50)');
    rerender(<Label testID="label">CEP</Label>);
    expect(words().style.textShadow).toBe('');
  });

  it('draws its helper under it, in the secondary ink, and in the danger one on error', () => {
    const { rerender } = draw({ helperText: 'Só números' });
    expect(words('Só números').style).toMatchObject({ fontSize: '12px', marginTop: '4px' });
    expect(words('Só números').style.color).toBe(drawn(theme.palette.text.secondary));
    expect(label()).not.toHaveTextContent('Só números');
    rerender(<Label error helperText="CEP inválido">CEP</Label>);
    expect(words('CEP inválido').style.color).toBe(drawn(inkOf(theme.palette.danger)));
  });

  it('wraps long words, and cuts them at one line with nowrap or truncate', () => {
    const { rerender } = draw({ children: LONG });
    expect(words(LONG)).toHaveStyle({ flexShrink: '1' });
    expect(getComputedStyle(words(LONG)).whiteSpace).toBe('pre-wrap');
    for (const cut of [{ nowrap: true }, { truncate: true }]) {
      rerender(<Label {...cut}>{LONG}</Label>);
      expect(getComputedStyle(words(LONG)).whiteSpace).toBe('nowrap');
    }
  });

  // The widths are given here: the `BesideAControl` story and the packed harness measure real ones.
  it.each<[string, LabelProps, string[], Record<string, unknown>]>([
    ['the longest word, whatever the label\'s length', { children: LONG }, ['Nome', 'completo', 'do', 'responsável', 'pelo', 'recebimento', 'da', 'encomenda', 'no', 'endereço', 'de', 'entrega'], { paddingLeft: '8px', paddingRight: '8px' }],
    ['its words and the space round them, xs', { children: 'Rua e número', size: 'xs' }, ['Rua', 'e', 'número'], { paddingLeft: '4px', paddingRight: '4px' }],
    ['its words and the space round them, xl', { children: 'Rua e número', size: 'xl' }, ['Rua', 'e', 'número'], { paddingLeft: '12px', paddingRight: '12px' }],
    ['its words and its border', { children: 'Rua e número', variant: 'outlined' }, ['Rua', 'e', 'número'], { borderLeftWidth: '1px', borderRightWidth: '1px' }],
    ['its words alone when minimal', { children: 'Rua e número', variant: 'minimal' }, ['Rua', 'e', 'número'], { paddingLeft: '0px', borderLeftWidth: '0px' }],
    ['words inside an element', { children: <Text>Rua e número</Text> }, ['Rua', 'e', 'número'], { paddingLeft: '8px' }],
    ['a word of 19 letters, as one of 18', { children: 'a'.repeat(19) }, ['a'.repeat(18)], { paddingLeft: '8px' }],
    ['an e-mail, as 18 letters of it', { children: 'financeiro.contasapagar@restaurantesaborcaseiro.com.br' }, ['financeiro.contasa'], { paddingLeft: '8px' }],
    ['a code broken after its hyphen, never at its points', { children: 'CNPJ 12.345.678/0001-90' }, ['CNPJ', '12.345.678/0001-', '90'], { paddingLeft: '8px' }],
    ['a price that a no-break space holds together', { children: 'Taxa de R$\u00a01.234,56' }, ['Taxa', 'de', 'R$\u00a01.234,56'], { paddingLeft: '8px' }],
  ])('gives way in a row down to %s', async (_case, props, unbroken, insets) => {
    draw(props);
    expect(measuredWords()).toEqual(unbroken);
    expect(narrowest()).toHaveStyle(insets);
    await layOutWords(100);
    expect(label()).toHaveStyle({ flexShrink: '1', minWidth: '101px' });
  });

  it('holds the place of its spinner', () => {
    draw({ children: 'Rua e número', loading: true });
    expect(narrowest().lastElementChild).toHaveStyle({ width: '16px', marginLeft: '4px' });
  });

  it('gives way down to its widest word with its mark and its icon beside it', async () => {
    draw({ children: 'Rua e número', required: true, icon: '#' });
    // The words, the mark's margin, and nothing where the icon's gap ends.
    const [, mark, icon] = [...narrowest().children];
    expect(mark).toHaveStyle({ marginLeft: '4px' });
    expect(icon).toBeEmptyDOMElement();
    await layOutWords(100);
    await layOut(words('#').parentElement!, 30);
    expect(label()).toHaveStyle({ flexShrink: '0' });
    // One mark alone: a screen that is asked for its `*` finds the one drawn.
    await layOut(words('*'), 8);
    // And one pixel for each of the three measures.
    expect(label()).toHaveStyle({ minWidth: '141px' });
  });

  // jsdom knows no `paddingStart` and no `columnGap`: the packed harness holds those two.
  it.each<[string, ViewStyle, Record<string, unknown>]>([
    ['paddingLeft', { paddingLeft: 24 }, { paddingLeft: '24px' }],
    ['paddingRight', { paddingRight: 24 }, { paddingRight: '24px' }],
    ['paddingTop', { paddingTop: 24 }, { paddingTop: '24px' }],
    ['borderLeftWidth', { borderLeftWidth: 12 }, { borderLeftWidth: '12px' }],
  ])('measures its caller\'s %s with its words', (_case, style, measured) => {
    draw({ children: 'Rua e número', style: [{ width: 300, marginLeft: 5 }, style] });
    expect(narrowest()).toHaveStyle(measured);
    expect(narrowest()).not.toHaveStyle({ width: '300px' });
    expect(narrowest()).not.toHaveStyle({ marginLeft: '5px' });
  });

  it('leaves out of its measure a share of the row, unknown there', () => {
    draw({ children: 'Rua e número', style: { paddingLeft: '10%', paddingRight: 24 } });
    expect(narrowest()).toHaveStyle({ paddingRight: '24px' });
    expect(narrowest()).not.toHaveStyle({ paddingLeft: '10%' });
  });

  it('keeps every word of a text beside another whole, each in its own type', async () => {
    draw({ children: <>Total do pedido <Text weight="bold" size="lg">R$ 89,90</Text></> });
    const [run, price] = heldItems();
    expect(measuredWords()).toEqual(['Total', 'do', 'pedido', 'R$', '89,90']);
    const { fontSize, fontWeight } = words('R$ 89,90').style;
    expect(words('89,90').style).toMatchObject({ fontSize, fontWeight });
    expect([fontSize, fontWeight]).toEqual(['18px', '700']);
    await layOut(run!, 52);
    await layOut(price!, 40);
    await layOutWords(120);
    expect(words('Total do pedido')).toHaveStyle({ flexShrink: '1', minWidth: '52.5px' });
    expect(words('R$ 89,90').parentElement).toHaveStyle({ flexShrink: '1', minWidth: '40.5px' });
    expect(label()).toHaveStyle({ minWidth: '122px' });
  });

  it('gives no minimum of its own to the only words, which the label\'s holds', async () => {
    draw({ children: 'Rua e número', style: { width: 40 } });
    await layOut(heldItems()[0]!, 52);
    await layOutWords(60);
    expect(words('Rua e número')).toHaveStyle({ minWidth: '0px' });
    expect(label()).toHaveStyle({ minWidth: '40px' });
  });

  it.each<[string, React.ReactNode, string[], string]>([
    ['from a text into the one inside it', <Text key="a">Total R$<Text weight="bold">1.234,56</Text></Text>, ['Total', 'R$1.234,56'], '1.234,56'],
    ['out of it again', <Text key="a">Paga<Text weight="bold">men</Text>to do dia</Text>, ['Pagamento', 'do', 'dia'], 'men'],
    ['through three', <Text key="a">Cód<Text>igo<Text weight="bold">12</Text></Text></Text>, ['Código12'], '12'],
  ])('holds a piece whole that crosses %s', (_case, children, unbroken, bold) => {
    draw({ children: <>Nome do local {children}</> });
    expect(measuredWords().slice(3)).toEqual(unbroken);
    const crossing = [...heldItems()[1]!.querySelectorAll<HTMLElement>('*')].filter(({ textContent }) => textContent === bold);
    expect(crossing[0]!.style.fontWeight).toBe('700');
  });

  it('measures a text in the letters its own style gives it', () => {
    draw({ children: <Text style={{ fontSize: 24, letterSpacing: 2 }}>Rua e número</Text> });
    const pieces = [...heldItems()[0]!.children] as HTMLElement[];
    expect(pieces.map(({ style }) => [style.fontSize, style.letterSpacing])).toEqual(Array(3).fill(['24px', '2px']));
  });

  it.each<[string, ViewStyle, Record<string, string>]>([
    ['margins', { marginLeft: 24, marginRight: 6 }, { marginLeft: '24px', marginRight: '6px' }],
    ['padding', { paddingLeft: 12 }, { paddingLeft: '12px' }],
    ['width', { width: 90 }, { width: '90px' }],
    ['minWidth', { minWidth: 120 }, { minWidth: '120px' }],
    ['maxWidth', { maxWidth: 50 }, { maxWidth: '50px' }],
  ])('measures the %s of a text with its words', (_case, style, measured) => {
    draw({ children: <Text style={style}>Nome do local</Text> });
    expect(heldItems()[0]!.firstElementChild).toHaveStyle(measured);
  });

  it('leaves out of its measure a share a text asks of the row, unknown there', () => {
    draw({ children: <Text style={{ paddingLeft: '10%', paddingRight: 24 }}>Nome do local</Text> });
    const piece = heldItems()[0]!.firstElementChild as HTMLElement;
    expect([piece.style.paddingLeft, piece.style.paddingRight]).toEqual(['', '24px']);
  });

  it('leaves a child on the side of the line it asks for', () => {
    draw({ children: <>Nome <Text style={{ alignSelf: 'flex-end' }}>do local</Text></> });
    expect(drawnWords().lastElementChild).toHaveStyle({ alignSelf: 'flex-end' });
  });

  const Money = (): React.JSX.Element => <Text>R$ 1.234,56</Text>;
  it.each<[string, React.ReactNode]>([
    ['a text round a component', <Text key="a">Por <Money /></Text>],
    ['a text round a text round a component', <Text key="a">Por <Text><Money /></Text></Text>],
    ['an element of another kind round a component', <Link key="a" to="/termos">Termos de uso por <Money /></Link>],
    ['a row of texts', <Stack key="a" direction="row"><Text>Nome completo</Text><Text>do dono</Text></Stack>],
  ])('keeps as wide as it is drawn: %s', async (_case, children) => {
    render(<NavigationProvider binding={binding}><Label dataTestId="label">Total do pedido {children}</Label></NavigationProvider>);
    expect(measuredWords()).toEqual(['Total', 'do', 'pedido']);
    const [, element] = [...drawnWords().children];
    expect(element).toHaveStyle({ flexShrink: '0', maxWidth: '100%' });
    await layOutWords(130);
    expect(label()).toHaveStyle({ flexShrink: '0' });
    await layOut(element!, 60);
    expect(label()).toHaveStyle({ flexShrink: '1', minWidth: '192px' });
  });

  it('measures a text inside a text in the type of both', () => {
    draw({ children: <Text size="lg">Aceito os <Text weight="bold">termos</Text></Text> });
    expect(measuredWords()).toEqual(['Aceito', 'os', 'termos']);
    const [outer, , inner] = [...heldItems()[0]!.children] as HTMLElement[];
    expect(inner!.style.fontSize).toBe(outer!.style.fontSize);
    expect((inner!.firstElementChild as HTMLElement).style.fontWeight).toBe('700');
  });

  it('measures the words of a link in the larger of the label\'s type and the body\'s', () => {
    const children = <Link to="/termos">Termos de uso</Link>;
    render(<NavigationProvider binding={binding}><Label dataTestId="label" size="xs">{children}</Label></NavigationProvider>);
    // Once in each type: the wider of the two is what the box measures.
    expect(measuredWords()).toEqual(['Termos', 'de', 'uso', 'Termos', 'de', 'uso']);
    expect(screen.getAllByText('uso').map(({ style }) => style.fontSize)).toEqual(['', '16px']);
  });

  it('keeps an element that is no text as wide as it is drawn', async () => {
    draw({ children: <><Chip label="Novo" />Nome do estabelecimento</> });
    const chip = screen.getByText('Novo').closest('[data-testid="label"] > div > div')!;
    expect(chip).toHaveStyle({ flexShrink: '0', maxWidth: '100%' });
    await layOutWords(130);
    expect(label()).toHaveStyle({ flexShrink: '0' });
    await layOut(chip, 60);
    expect(label()).toHaveStyle({ flexShrink: '1', minWidth: '192px' });
  });

  /** A child with a state of its own, and what became of it. */
  const life = vi.fn();
  const Counter = (_props: { children?: string }): React.JSX.Element => {
    const [count, setCount] = React.useState(0);
    React.useEffect(() => {
      life('mounted');
      return () => { life('unmounted'); };
    }, []);
    return <RNText testID="counter" onPress={() => setCount((last) => last + 1)}>{`n${count}`}</RNText>;
  };
  it.each<[string, LabelProps, LabelProps]>([
    ['words come before it', { children: <>{null}<Counter /></> }, { children: <>{'Erro '}<Counter /></> }],
    ['its own words grow', { children: <Counter>termos</Counter> }, { children: <Counter>termos de uso da loja</Counter> }],
    ['another element comes after it', { children: <><Counter />{null}</> }, { children: <><Counter /><Text>do local</Text></> }],
    ['words come into the text round it', { children: <Text>{null}<Counter>a</Counter></Text> }, { children: <Text>Por <Counter>a</Counter></Text> }],
    ['a component comes into the text round it', { children: <Text><Counter>a b</Counter>{null}</Text> }, { children: <Text><Counter>a b</Counter><Money /></Text> }],
    ['the mark, the icon and the spinner come', { children: <Counter /> }, { children: <Counter />, required: true, icon: '#', loading: true }],
    ['a press comes', { children: <Counter /> }, { children: <Counter />, onClick: () => {} }],
  ])('keeps the state of a child when %s, and when they go', (_case, before, after) => {
    life.mockClear();
    const { rerender } = render(<Label {...before} />);
    fireEvent.click(screen.getByTestId('counter'));
    for (const props of [after, before]) {
      rerender(<Label {...props} />);
      expect(screen.getByTestId('counter')).toHaveTextContent('n1');
    }
    expect(life.mock.calls).toEqual([['mounted']]);
  });

  it('still knows the drawn width of a child when words come before it', async () => {
    const chip = <Chip key="chip" label="Novo" />;
    const { rerender } = render(<Label dataTestId="label">{null}{chip}{'do local'}</Label>);
    await layOutWords(130);
    await layOut(drawnWords().firstElementChild!, 60);
    expect(label()).toHaveStyle({ minWidth: '192px' });
    rerender(<Label dataTestId="label">{'Loja '}{chip}{'do local'}</Label>);
    expect(label()).toHaveStyle({ minWidth: '193px' });
  });

  it('listens to a plain box round its insets, whose size changes with them', () => {
    draw({ children: 'Rua e número', style: { paddingLeft: 24 } });
    expect(layout.observed.has(heard())).toBe(true);
    expect(layout.observed.has(narrowest())).toBe(false);
    expect(heard()).toHaveStyle({ paddingLeft: '0px' });
  });

  it('counts nothing for words it only says', () => {
    draw({ children: <>Rua e número<VisuallyHidden>campo obrigatório</VisuallyHidden></> });
    expect(measuredWords()).toEqual(['Rua', 'e', 'número']);
  });

  it('forgets the width of longer words it had before', async () => {
    const { rerender } = render(<Label dataTestId="label">Nome completo<Text>do cliente</Text></Label>);
    await layOut(heldItems()[0]!, 70);
    expect(words('Nome completo')).toHaveStyle({ minWidth: '70.5px' });
    rerender(<Label dataTestId="label">Nome<Chip label="Novo" /></Label>);
    expect(words('Nome')).toHaveStyle({ minWidth: '0px' });
  });

  it('measures its words in the type it draws them in', () => {
    draw({ children: 'Rua e número', weight: 'bold', transform: 'uppercase', size: 'lg' });
    const drawnIn = words('Rua e número').style;
    const { fontFamily, fontSize, fontWeight, textTransform } = drawnIn;
    expect(words('número').style).toMatchObject({ fontFamily, fontSize, fontWeight, textTransform });
    expect([fontWeight, textTransform]).toEqual(['700', 'uppercase']);
  });

  it('keeps the measured words out of its layout, its name and the way of a touch', () => {
    render(joined({ children: 'Rua e número' }));
    expect(unseen()).toHaveStyle({ position: 'absolute', width: '0px', height: '0px', overflowX: 'hidden', overflowY: 'hidden' });
    expect(getComputedStyle(unseen()).pointerEvents).toBe('none');
    expect(screen.getByRole('textbox', { name: 'Rua e número' })).toBe(screen.getByTestId('cep'));
  });

  it('gives them a blank name on iOS, where a pressable round the label reads hidden words into its own', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    draw({ children: 'Rua e número' });
    expect(unseen()).toHaveAttribute('aria-label', ' ');
  });

  it('keeps its words whole until they are measured', async () => {
    draw({ children: 'Rua e número' });
    expect(label()).toHaveStyle({ flexShrink: '0' });
    await layOutWords(100);
    expect(label()).toHaveStyle({ flexShrink: '1' });
  });

  it('is measured again when its type grows, the reader\'s font size included', async () => {
    draw({ children: 'Rua e número' });
    await layOutWords(100);
    await layOutWords(200);
    expect(label()).toHaveStyle({ minWidth: '201px' });
  });

  it.each<[string, LabelProps['style'], string]>([
    ['a narrower width', { width: 90 }, '90px'],
    ['a narrower maxWidth, in a list of styles', [{ marginTop: 7 }, { maxWidth: 90 }], '90px'],
    ['a wider width', { width: 300 }, '101px'],
    ['width that is "auto"', { width: 'auto' }, '101px'],
    ['a share of the row', { width: '30%' }, '0px'],
    ['a share of the row at most', { maxWidth: '30%' }, '0px'],
  ])('never holds more than its caller\'s %s', async (_case, style, floor) => {
    draw({ children: 'Rua e número', style });
    await layOutWords(100);
    expect(label()).toHaveStyle({ flexShrink: '1', minWidth: floor });
  });

  it.each<[string, React.ReactNode]>([
    ['plain words', 'Rua e número'],
    ['words in an element', <Text key="words">Rua e número</Text>],
  ])('is not squashed under %s in a column too short for it', async (_case, children) => {
    draw({ children, variant: 'outlined' });
    await layOutWords(100, 48, 14);
    // 47 for the words, 14 for the insets measured.
    expect(label()).toHaveStyle({ minHeight: '61px' });
  });

  it.each([['height'], ['maxHeight']] as const)('is as low as its caller asks with %s', async (side) => {
    draw({ children: 'Rua e número', style: { [side]: 20 } });
    await layOutWords(100, 48);
    expect(label()).toHaveStyle({ minHeight: '20px' });
  });

  it('draws no box for no words, which would add a gap beside its mark', () => {
    draw({ children: '', required: true });
    expect([...label().children].map((part) => part.textContent)).toEqual(['*']);
  });

  const Words = (): React.JSX.Element => <>{LONG}</>;
  it.each<[string, React.ReactNode, LabelProps['size']]>([
    ['one word', 'CEP', 'md'],
    ['one word, xs', 'CEP', 'xs'],
    ['one word, xl', 'CEP', 'xl'],
    ['a word of 18 letters', 'a'.repeat(18), 'md'],
    ['a component, whose words it cannot read', <Words key="words" />, 'md'],
  ])('keeps its own width in a row with %s', (_case, children, size) => {
    draw({ children, size });
    expect(label()).toHaveStyle({ flexShrink: '0' });
    expect(label().querySelectorAll('[aria-hidden="true"]')).toHaveLength(0);
  });

  /** One line of `md` is 24 high: two, and the word is cut. */
  it.each<[string, LabelProps, string, number]>([
    ['one word', { children: 'Complemento' }, '107px', 0],
    ['one word with its mark', { children: 'Complemento', required: true }, '116px', 8],
    ['an amount', { children: 'R$\u00a01.234.567,00' }, '107px', 0],
  ])('holds %s whole in a field narrower than it, once it is drawn on two lines', async (_case, props, floor, mark) => {
    render(joined(props));
    expect(label().querySelectorAll('[aria-hidden="true"]')).toHaveLength(0);
    await layOut(drawnWords(), 75, 24);
    expect(label().querySelectorAll('[aria-hidden="true"]')).toHaveLength(0);
    await layOut(drawnWords(), 75, 48);
    expect(measuredWords()).toEqual([props.children]);
    if (mark) await layOut(words('*'), mark);
    await layOut(heard(), 106, 12);
    expect(label()).toHaveStyle({ flexShrink: '0', minWidth: floor });
    expect(label().style.minHeight).toBe('');
    // Whole again, it keeps the width that made it so.
    await layOut(drawnWords(), 106, 24);
    expect(label()).toHaveStyle({ minWidth: floor });
  });

  it('holds a text of one word whole from the start, its line being of a height of its own', async () => {
    render(joined({ children: <Text size="xs">Complemento</Text> }));
    expect(measuredWords()).toEqual(['Complemento']);
    await layOutWords(80, 16);
    expect(label()).toHaveStyle({ flexShrink: '0', minWidth: '81px' });
  });

  it('is not widened by its floor under an element as wide as it is drawn, which wraps by itself', async () => {
    const Address = (): React.JSX.Element => <Text>Endereço de entrega</Text>;
    render(joined({ children: <>CEP<Address /></> }));
    await layOut(drawnWords(), 75, 96);
    expect(label().querySelectorAll('[aria-hidden="true"]')).toHaveLength(0);
    expect(label().style.minWidth).toBe('');
  });

  it('may break one long word inside its box', () => {
    draw({ children: 'financeiro@restaurante.com.br' });
    expect(words('financeiro@restaurante.com.br')).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
  });

  it('gives its box the caller\'s style, props and ref', () => {
    const ref = React.createRef<View>();
    render(<Label ref={ref} testID="label" nativeID="rotulo" style={{ marginTop: 7 }}>CEP</Label>);
    expect(label()).toHaveStyle({ marginTop: '7px' });
    expect(label()).toHaveAttribute('id', 'rotulo');
    expect(ref.current).toBe(label());
  });

  it('gives its box the ref when it can be pressed', () => {
    const ref = React.createRef<View>();
    render(<Label ref={ref} dataTestId="label" onClick={vi.fn()}>CEP</Label>);
    expect(ref.current).toBe(label());
  });
});

describe('Label (native): the pulse', () => {
  const settled = async (): Promise<void> => {
    await act(async () => { await Promise.resolve(); });
  };

  it('breathes when asked to', async () => {
    reducedMotion(false);
    draw({ pulse: true });
    await waitFor(() => expect(label().style.opacity).not.toBe(''));
  });

  it('stands still for a person who asked for less motion', async () => {
    reducedMotion(true);
    draw({ pulse: true });
    await settled();
    expect(label().style.opacity).toBe('');
  });

  it('stands still by default', async () => {
    reducedMotion(false);
    draw();
    await settled();
    expect(label().style.opacity).toBe('');
  });
});

it('measures a Text of the caller the same in a box that says what its words look like', () => {
  const unseen = (said: boolean): string | undefined => {
    cleanup();
    render(
      <UiProvider>
        <Box text={said ? { align: 'end', color: 'danger', noWrap: true } : undefined}><Label testID="label"><Text>Nome</Text></Label></Box>
      </UiProvider>,
    );
    return screen.getAllByText('Nome', { ignore: false }).map((one) => one.closest('[aria-hidden="true"]')?.outerHTML).find(Boolean);
  };
  const plain = unseen(false);
  expect(plain).toContain('Nome');
  expect(unseen(true)).toBe(plain);
});
