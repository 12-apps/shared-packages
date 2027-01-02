import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, ScrollView, Text as RNText, TextInput, type EmitterSubscription, type KeyboardEvent } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { alertDialogLook, footColumnSides, footLayerStyle, footLiftStyle, footPaperStyle, layerStyle, liftStyle } from './AlertDialog.look.native';
import { AlertDialog, type AlertDialogProps, type AlertDialogVariant } from './index.native';
import { Button } from '../../form/Button/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { neutralTones } from '../../../tokens/neutral-tones';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { dialogBackdrop } from '../../feedback/Dialog/Dialog.look.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, ScrollView: vi.fn((props) => React.createElement(actual.ScrollView, props)) };
});

/**
 * How the dialog looks and where it stands, through react-native-web. jsdom
 * lays nothing out, so geometry is asserted as the style that decides it.
 */
const TITLE = 'Remover a comanda 12?';
const LIGHT = createUiTheme({ mode: 'light' });
const DARK = createUiTheme({ mode: 'dark' });
const VARIANTS: AlertDialogVariant[] = ['default', 'destructive', 'glass'];
/** Every corner takes the paper's radius; one stands for the four. */
const ROUND = { borderTopLeftRadius: '16px' };
const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

const tree = (props: Partial<AlertDialogProps> = {}, theme: UiTheme = LIGHT): React.ReactElement => (
  <UiProvider theme={theme}>
    <AlertDialog open title={TITLE} description="Os itens saem da mesa." {...props} />
  </UiProvider>
);
const ask = (props?: Partial<AlertDialogProps>, theme?: UiTheme): ReturnType<typeof render> => render(tree(props, theme));

const part = (suffix: string): HTMLElement => screen.getByTestId(`alert-dialog-${suffix}`);
const paper = (): HTMLElement => screen.getByTestId('alert-dialog');
const layer = (): HTMLElement => paper().parentElement as HTMLElement;
const heading = (): HTMLElement => screen.getByRole('heading', { name: TITLE });
const inked = (root: HTMLElement): string | null | undefined => root.querySelector('svg')?.getAttribute('fill');
const slotOf = (button: 'cancel' | 'confirm'): HTMLElement => part(`${button}-button`).parentElement as HTMLElement;

const lay = async (node: Element, height: number): Promise<void> => {
  Object.defineProperty(node, 'offsetHeight', { configurable: true, value: height });
  (node as HTMLElement).getBoundingClientRect = () => new DOMRect(0, 0, 320, height);
  await act(async () => {
    (node as Element & { __reactLayoutHandler: (event: unknown) => void }).__reactLayoutHandler({
      nativeEvent: { layout: { y: 0, height } },
    });
  });
};

/** react-native-web takes the window from here, and jsdom leaves it at 0. */
function setWindowWidth(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

beforeEach(() => setWindowWidth(1280));
afterEach(() => {
  setWindowWidth(0);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('AlertDialog (native) paper', () => {
  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ])('paints each variant from the %s theme', (_mode, theme) => {
    const { palette } = theme;
    ask({}, theme);
    expect(paper()).toHaveStyle({
      backgroundColor: palette.background.paper,
      ...ROUND,
      borderTopWidth: '1px',
      borderTopColor: alpha(palette.divider, 0.2),
      maxWidth: '600px',
      maxHeight: '100%',
      overflowX: 'hidden',
      outlineWidth: '0px',
    });
    expect(part('backdrop')).toHaveStyle(dialogBackdrop(false) as Record<string, unknown>);
    cleanup();
    ask({ variant: 'destructive' }, theme);
    expect(paper()).toHaveStyle({
      backgroundColor: blend(palette.background.paper, palette.danger.main, 0.05),
      borderTopColor: alpha(palette.danger.main, 0.2),
    });
    cleanup();
    ask({ variant: 'glass' }, theme);
    expect(paper()).toHaveStyle({ backgroundColor: alpha(palette.background.paper, 0.95) });
  });

  it.each([LIGHT, DARK].flatMap((theme) => VARIANTS.flatMap((variant) => [3, 4.5].map((nonText) => ({ theme, mode: theme.mode, variant, nonText })))))(
    'draws the icon and the X at the $nonText a theme declares for a mark: $variant, $mode',
    ({ theme, variant, nonText }) => {
      const { paper: bare, danger } = { paper: theme.palette.background.paper, danger: theme.palette.danger.main };
      const ground = variant === 'destructive' ? blend(bare, danger, 0.05) : bare;
      const { icon, close } = alertDialogLook({ ...theme, contrast: { nonText } }, variant, false, false);
      for (const mark of [icon, close]) expect(getContrastRatio(mark, ground)).toBeGreaterThanOrEqual(nonText);
    },
  );

  it('halos the paper in the primary hue under glow, and lets it out of the paper', () => {
    ask();
    const plain = paper().style.boxShadow;
    expect(plain).not.toBe('');
    cleanup();
    ask({ glow: true });
    expect(paper().style.boxShadow).not.toBe(plain);
    expect(paper().style.boxShadow).toContain('0px 0px 30px 10px');
    expect(paper().style.boxShadow).toContain('rgba(99,102,241,0.30)');
    expect(paper()).toHaveStyle({ overflowX: 'visible' });
  });

  it('rings the paper under pulse alone, in the primary hue and the paper corners', () => {
    ask();
    expect(screen.queryAllByTestId('alert-dialog-pulse')).toHaveLength(0);
    cleanup();
    ask({ pulse: true });
    expect(part('pulse')).toHaveStyle({ borderTopColor: LIGHT.palette.primary.main, ...ROUND, opacity: '0.3' });
    expect(paper()).toHaveStyle({ overflowX: 'visible' });
    expect(paper()).toContainElement(part('pulse'));
  });

  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ])('paints its words, its icon and its X in the inks of the %s look', (_mode, theme) => {
    for (const variant of VARIANTS) {
      const look = alertDialogLook(theme, variant, false, false);
      ask({ variant, children: 'Mesa 4' }, theme);
      expect(heading()).toHaveStyle({ color: look.title });
      expect(part('description').firstElementChild).toHaveStyle({ color: look.description });
      expect(screen.getByText('Mesa 4')).toHaveStyle({ color: look.title });
      expect(inked(part('icon'))).toBe(look.icon);
      expect(inked(part('close-button'))).toBe(look.close);
      cleanup();
    }
  });
});

describe('alertDialogLook inks', () => {
  /** A host's own hues, too pale for a pale paper and too dark for a dark one. */
  const pale = createUiTheme({
    mode: 'light',
    palette: { primary: { main: '#FDE68A' }, danger: { main: '#FECACA' } },
  });
  /** A paper on which the theme's soft text does not read. */
  const grey = createUiTheme({ mode: 'light', palette: { background: { paper: '#8A8A8A' } } });
  const flat = (theme: UiTheme, variant: AlertDialogVariant): string[] => {
    const { paper: ground } = theme.palette.background;
    if (variant === 'destructive') return [blend(ground, theme.palette.danger.main, 0.05)];
    if (variant === 'glass') return ['#000000', '#FFFFFF'].map((page) => blend(page, ground, 0.95));
    return [ground];
  };
  const cases = [
    ['light', LIGHT],
    ['dark', DARK],
    ['pale', pale],
    ['mid-grey', grey],
  ].flatMap(([name, theme]) => VARIANTS.map((variant) => [name, variant, theme] as [string, AlertDialogVariant, UiTheme]));

  it.each(cases)('reads on every ground of the %s theme, %s', (_name, variant, theme) => {
    const look = alertDialogLook(theme, variant, false, false);
    for (const ground of flat(theme, variant)) {
      for (const [ink, floor] of [
        [look.title, 4.5],
        [look.description, 4.5],
        [look.icon, 3],
        [look.close, 3],
      ] as const) {
        expect(getContrastRatio(blend(ground, ink, decomposeColor(ink).values[3] ?? 1), ground)).toBeGreaterThanOrEqual(floor);
      }
    }
  });

  it("keeps the theme's own hues where they already read", () => {
    expect(alertDialogLook(LIGHT, 'default', false, false)).toMatchObject({
      icon: LIGHT.palette.primary.main,
      title: LIGHT.palette.text.primary,
      description: LIGHT.palette.text.secondary,
    });
    // The web's grey is 2.68:1 on the white paper: it is held where the X reads.
    expect(neutralTones(LIGHT).muted).toBe('#9e9e9e');
    expect(alertDialogLook(LIGHT, 'destructive', false, false).icon).toBe(LIGHT.palette.danger.main);
  });
});

describe('AlertDialog (native) title row', () => {
  it('stands the icon beside the title, clear of the X', () => {
    ask();
    expect(part('title')).toHaveStyle({ flexDirection: 'row', alignItems: 'center', paddingRight: '48px' });
    expect(heading().style).toMatchObject({ flexShrink: '1', fontSize: '20px', fontWeight: '600' });
  });

  it('stands the icon over the title on a phone, level with the X, the title free of it', () => {
    setWindowWidth(479);
    ask();
    expect(part('title')).toHaveStyle({ flexDirection: 'column', alignItems: 'flex-start', paddingRight: '24px' });
    expect(part('icon')).toHaveStyle({ minHeight: '24px' });
    cleanup();
    setWindowWidth(480);
    ask();
    expect(part('title')).toHaveStyle({ flexDirection: 'row' });
    expect(part('icon')).not.toHaveStyle({ minHeight: '24px' });
  });

  it('keeps a title with no icon clear of the X on a phone too', () => {
    setWindowWidth(320);
    ask({ icon: null });
    expect(part('title')).toHaveStyle({ flexDirection: 'row', paddingRight: '48px' });
  });

  it('gives the title the room of an X that is not drawn', () => {
    ask({ showCloseButton: false });
    expect(part('title')).toHaveStyle({ paddingRight: '24px' });
  });

  it('puts the X in the corner, over the title and before it in reading order', () => {
    ask();
    const corner = part('close-button').parentElement as HTMLElement;
    expect(corner).toHaveStyle({ position: 'absolute', top: '8px', right: '8px', zIndex: '1' });
    expect(corner.compareDocumentPosition(part('title'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('sets an icon given as text in the ink of the title', () => {
    ask({ icon: '!' });
    expect(screen.getByText('!')).toHaveStyle({ color: LIGHT.palette.text.primary });
  });
});

describe('AlertDialog (native) buttons', () => {
  /** What a solid `Button` of that color is filled with. */
  const filled = (color: 'primary' | 'danger'): { backgroundColor: string } => {
    const { unmount } = render(<Button color={color} testID={`solid-${color}`}>x</Button>);
    const { backgroundColor } = getComputedStyle(screen.getByTestId(`solid-${color}`));
    unmount();
    return { backgroundColor };
  };
  const order = (): (string | null | undefined)[] =>
    [...part('actions').querySelectorAll('button')].map((button) => button.getAttribute('data-testid'));

  it('fills the confirm, last, and leaves the cancel a neutral outline', () => {
    ask();
    expect(order()).toEqual(['alert-dialog-cancel-button', 'alert-dialog-confirm-button']);
    expect(part('confirm-button')).toHaveStyle(filled('primary'));
    expect(part('cancel-button')).not.toHaveStyle(filled('primary'));
    expect(part('cancel-button').querySelector('div')).toHaveStyle({ color: LIGHT.palette.text.primary });
    cleanup();
    ask({ variant: 'destructive' });
    expect(part('confirm-button')).toHaveStyle(filled('danger'));
  });

  it('fills the cancel, last, under emphasis="cancel", in the primary hue whatever the variant', () => {
    ask({ variant: 'destructive', emphasis: 'cancel' });
    expect(order()).toEqual(['alert-dialog-confirm-button', 'alert-dialog-cancel-button']);
    expect(part('cancel-button')).toHaveStyle(filled('primary'));
    expect(part('confirm-button')).not.toHaveStyle(filled('danger'));
    expect(part('confirm-button').querySelector('div')).toHaveStyle({ color: LIGHT.palette.text.primary });
  });

  it('keeps the confirm filled when the emphasised cancel is not drawn', () => {
    ask({ emphasis: 'cancel', showCancel: false });
    expect(part('confirm-button')).toHaveStyle(filled('primary'));
  });

  it.each<[string, number, Partial<AlertDialogProps>, string]>([
    ['end the row on a wide window', 480, {}, ''],
    ['share it on a phone', 479, {}, '1'],
    ['share it under emphasis="cancel"', 1280, { emphasis: 'cancel' }, '1'],
    ['keep a lone one to its own width', 320, { showCancel: false }, ''],
  ])('%s', (_name, width, props, flexGrow) => {
    setWindowWidth(width);
    ask(props);
    const style = (button: 'cancel' | 'confirm'): CSSStyleDeclaration => getComputedStyle(slotOf(button));
    expect(style('confirm')).toMatchObject({ flexGrow, flexShrink: '1', maxWidth: '100%', minWidth: '0px' });
    if (props.showCancel !== false) expect(style('cancel').flexGrow).toBe(flexGrow);
  });

  it('stacks a pair too long for the row with the filled one on top, at the end', () => {
    ask();
    expect(part('actions')).toHaveStyle({
      flexDirection: 'row',
      flexWrap: 'wrap-reverse',
      justifyContent: 'flex-end',
      columnGap: '16px',
    });
    // 8 px between the two, 16 over them and 24 under: half the gap is on each side of a button.
    for (const button of ['cancel', 'confirm'] as const) expect(slotOf(button)).toHaveStyle({ marginTop: '4px', marginBottom: '4px' });
    expect(part('actions').parentElement).toHaveStyle({ paddingTop: '12px', paddingBottom: '20px', paddingLeft: '24px' });
  });

  // jsdom rounds nothing: a device wraps a pair that exactly fills its row, for the hundredth of a pixel it rounds away.
  it.each<[string, number, Partial<AlertDialogProps>]>([
    ['on a wide window', 1280, {}],
    ['on a phone', 390, {}],
    ['under emphasis="cancel"', 1280, { emphasis: 'cancel' }],
    ['while loading', 1280, { loading: true }],
  ])('leaves a pair a hair to spare in its row %s', (_name, width, props) => {
    setWindowWidth(width);
    ask(props);
    const row = getComputedStyle(part('actions'));
    const last = part('actions').lastElementChild as HTMLElement;
    expect(part('actions').children).toHaveLength(3);
    expect(last).toBeEmptyDOMElement();
    const slack = getComputedStyle(last);
    expect(Number.parseFloat(slack.width)).toBeGreaterThan(0);
    expect(Number.parseFloat(slack.width)).toBeLessThan(0.1);
    // It costs the row nothing else: no height, and its own gap taken back.
    expect(slack.height).toBe('0px');
    expect(slack.marginLeft).toBe(`-${row.columnGap}`);
    // On a line of its own it would open a row gap.
    expect(Number.parseFloat(row.rowGap) || 0).toBe(0);
  });

  it('puts nothing beside a lone button, which has no pair to wrap from', () => {
    ask({ showCancel: false });
    expect(part('actions').children).toHaveLength(1);
  });

  describe('on both sides of loading', () => {
    const px = (value: string): number => Number.parseFloat(value) || 0;
    const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(part(id));
    /** What the pair takes of its row beside its labels: the wrap, and a paper as wide as its buttons, go by it. */
    const taken = (): number => {
      const { paddingLeft, paddingRight } = styleOf('confirm-button');
      const spinner = screen.queryByTestId('alert-dialog-loading-spinner') ? 20 : 0;
      return px(styleOf('actions').paddingLeft) + px(paddingLeft) + px(paddingRight) + spinner;
    };

    // The harness lays these out in a browser: one shape from the open on, at 320, 390 and 1280.
    it.each<[string, number, Partial<AlertDialogProps>, { row: string; button: string }]>([
      ['in a confirm that fills its share, at both its sides', 390, {}, { row: '0px', button: '26px' }],
      ['in one that shares a wide row', 1280, { emphasis: 'cancel' }, { row: '0px', button: '26px' }],
      ['at the start of a row that ends at the edge', 1280, {}, { row: '20px', button: '16px' }],
      ['beside a lone confirm', 390, { showCancel: false }, { row: '20px', button: '16px' }],
    ])('keeps the room of the spinner %s', (_name, width, props, at) => {
      setWindowWidth(width);
      const { rerender } = ask(props);
      expect(styleOf('actions').paddingLeft).toBe(at.row);
      expect(styleOf('confirm-button')).toMatchObject({ paddingLeft: at.button, paddingRight: at.button });
      const before = taken();
      rerender(tree({ ...props, loading: true }));
      expect(styleOf('actions').paddingLeft).toBe('0px');
      expect(styleOf('confirm-button')).toMatchObject({ paddingLeft: '16px', paddingRight: '16px', minWidth: '84px' });
      expect(taken()).toBe(before);
      rerender(tree(props));
      expect(taken()).toBe(before);
    });

    it('has the paper leave room for the spinner before it comes', () => {
      // A paper on a wide window is as wide as its buttons: what they take is what it leaves.
      setWindowWidth(1280);
      const { rerender } = ask();
      expect(styleOf('actions').paddingLeft).toBe('20px');
      const before = taken();
      rerender(tree({ loading: true }));
      const busy = styleOf('confirm-button');
      expect(part('loading-spinner')).toBeInTheDocument();
      // The spinner's 16 px and its 4 px gap, over the button's own padding.
      expect(before - px(busy.paddingLeft) - px(busy.paddingRight)).toBe(20);
      expect(taken()).toBe(before);
    });

    it('is as wide for the shortest label before the spinner as with it', () => {
      setWindowWidth(390);
      ask({ confirmText: 'Ok' });
      expect(styleOf('confirm-button').minWidth).toBe('84px');
      expect(styleOf('cancel-button').minWidth).toBe('64px');
    });

    it('draws one of each label, loading or not', () => {
      const once = (): void => ['Cancel', 'Confirm'].forEach((label) => expect(screen.getAllByText(label)).toHaveLength(1));
      const { rerender } = ask();
      once();
      rerender(tree({ loading: true }));
      once();
    });
  });

  it('keeps 40 px for a finger where the fields of the host are lower', () => {
    ask({}, createUiTheme({ mode: 'light', fieldHeight: 2 }));
    for (const button of ['cancel', 'confirm']) expect(part(`${button}-button`)).toHaveStyle({ minHeight: '40px' });
  });

  it('gives a finger 40 px, and a long label a second line inside its button', () => {
    ask({ confirmText: 'Remover a comanda e devolver todos os itens dela para a cozinha' });
    for (const button of ['cancel', 'confirm'] as const) {
      expect(Number.parseInt(getComputedStyle(part(`${button}-button`)).minHeight, 10)).toBeGreaterThanOrEqual(40);
      const label = part(`${button}-button`).querySelector('div') as HTMLElement;
      expect(label).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
      expect(getComputedStyle(label).whiteSpace).not.toBe('nowrap');
    }
  });
});

describe('AlertDialog (native) room', () => {
  type Handlers = {
    onLayout: (event: { nativeEvent: { layout: { height: number } } }) => void;
    onContentSizeChange: (width: number, height: number) => void;
    keyboardShouldPersistTaps: string;
    alwaysBounceVertical?: boolean;
    nestedScrollEnabled?: boolean;
  };
  type Host = HTMLElement & { scrollTo: ReturnType<typeof vi.fn> };
  const scrollView = (): ReturnType<typeof vi.fn> => vi.mocked(ScrollView as unknown as ReturnType<typeof vi.fn>);
  /** The props of the newest render: jsdom lays nothing out, so the test says the heights. */
  const handlers = (testID: string | undefined): Handlers =>
    scrollView().mock.calls.filter(([props]) => props.testID === testID).at(-1)?.[0] as Handlers;
  const outer = (): HTMLElement => part('content').parentElement?.parentElement as HTMLElement;
  const column = (): HTMLElement => part('content').parentElement as HTMLElement;

  beforeEach(() => scrollView().mockClear());

  /** react-native-web keeps a view's `onLayout` on its node. */

  it('keeps the margin of the web, or the safe area where that is wider', () => {
    render(
      <SafeAreaInsetsContext.Provider value={{ top: 59, right: 6, bottom: 34, left: 4 }}>{tree()}</SafeAreaInsetsContext.Provider>,
    );
    expect(layer()).toHaveStyle({
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: '67px',
      paddingRight: '32px',
      paddingBottom: '42px',
      paddingLeft: '32px',
    });
    expect(layerStyle(LIGHT, NO_INSETS)).toMatchObject({ paddingTop: 32, paddingRight: 32, paddingBottom: 32, paddingLeft: 32 });
    expect(layerStyle(LIGHT, { ...NO_INSETS, left: 59, right: 40 })).toMatchObject({ paddingLeft: 67, paddingRight: 48 });
  });

  it('never lets a wide child take the paper into that margin', () => {
    for (const [width, maxWidth] of [
      [320, '256px'],
      [663, '599px'],
      [664, '600px'],
    ] as const) {
      setWindowWidth(width);
      ask();
      expect(paper()).toHaveStyle({ maxWidth });
      cleanup();
    }
    setWindowWidth(320);
    render(
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 40, bottom: 0, left: 59 }}>{tree()}</SafeAreaInsetsContext.Provider>,
    );
    expect(paper()).toHaveStyle({ maxWidth: '205px' });
  });

  it('lifts off the keyboard, and only then', () => {
    expect(liftStyle(LIGHT, NO_INSETS, 0)).toBeNull();
    expect(liftStyle(LIGHT, { ...NO_INSETS, top: 24, bottom: 34 }, 300)).toEqual({ paddingTop: 32, paddingBottom: 308 });
  });

  it('gives the paper what the keyboard leaves, and takes it back when it closes', async () => {
    const listeners = new Map<string, (event: KeyboardEvent) => void>();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener);
      return { remove: () => listeners.delete(name) } as unknown as EmitterSubscription;
    });
    ask();
    await lay(layer(), 640);
    const endCoordinates = { screenX: 0, screenY: 340, width: 320, height: 300 };
    act(() => listeners.get('keyboardDidShow')?.({ endCoordinates } as KeyboardEvent));
    await waitFor(() => expect(layer()).toHaveStyle({ paddingBottom: '308px', paddingTop: '8px' }));
    act(() => listeners.get('keyboardDidHide')?.({ endCoordinates } as KeyboardEvent));
    await waitFor(() => expect(layer()).toHaveStyle({ paddingBottom: '32px', paddingTop: '32px' }));
  });

  it('scrolls the words between the title and the buttons, and lets a tap through with the keyboard up', () => {
    ask({ children: <RNText testID="child">lista</RNText> });
    expect(part('content')).toContainElement(part('description'));
    expect(part('content')).toContainElement(screen.getByTestId('child'));
    expect(part('content')).not.toContainElement(part('title'));
    expect(part('content')).not.toContainElement(part('actions'));
    const still = { keyboardShouldPersistTaps: 'handled', alwaysBounceVertical: false };
    expect(handlers('alert-dialog-content')).toMatchObject({ ...still, nestedScrollEnabled: true });
    expect(handlers(undefined)).toMatchObject(still);
    expect(getComputedStyle(part('content'))).toMatchObject({ flexShrink: '1', flexGrow: '1' });
    expect(part('title').parentElement).toHaveStyle({ flexShrink: '0' });
    expect(part('actions').parentElement?.parentElement).toHaveStyle({ flexShrink: '0' });
  });

  it('is as high as its words: the column never grows past them, and only the words take what is left', () => {
    ask();
    // A ScrollView grows by itself, and on a device a paper whose child grows is as high as the window.
    expect(getComputedStyle(outer())).toMatchObject({ flexGrow: '0', flexShrink: '1' });
    expect(Number(getComputedStyle(column()).flexGrow) || 0).toBe(0);
    expect(getComputedStyle(column()).flexShrink).toBe('1');
    expect(getComputedStyle(part('content')).flexGrow).toBe('1');
  });

  it('pads the words as the web does, and clears the X when no title stands beside it', () => {
    const padding = (): CSSStyleDeclaration => getComputedStyle(part('content').firstElementChild as Element);
    ask();
    expect(padding()).toMatchObject({ paddingTop: '8px', paddingBottom: '16px', paddingLeft: '24px', paddingRight: '24px' });
    cleanup();
    ask({ title: undefined });
    expect(padding()).toMatchObject({ paddingRight: '48px' });
    cleanup();
    ask({ title: undefined, showCloseButton: false });
    expect(padding()).toMatchObject({ paddingRight: '24px' });
  });

  const words = (height: number): void => act(() => handlers('alert-dialog-content').onContentSizeChange(320, height));

  it('holds the title, the buttons and 120 px of the words: a window shorter than that scrolls the column', async () => {
    ask();
    await lay(part('title').parentElement as Element, 64);
    await lay(part('actions').parentElement?.parentElement as Element, 80);
    words(900);
    expect(column()).toHaveStyle({ minHeight: '264px' });
    // Short words ask for no more than they need, and long ones that shrink follow.
    words(40);
    expect(column()).toHaveStyle({ minHeight: '184px' });
    await lay(part('title').parentElement as Element, 32);
    expect(column()).toHaveStyle({ minHeight: '152px' });
  });

  it('lets the words down to a line before a button is cut, and scrolls the column when even that is too much', async () => {
    const room = async (height: number): Promise<void> => {
      await act(async () => handlers(undefined).onLayout({ nativeEvent: { layout: { height } } }));
    };
    ask();
    // A title of six lines over two buttons of two lines, as a 320 x 568 phone lays them out.
    await lay(part('title').parentElement as Element, 280);
    await lay(part('actions').parentElement?.parentElement as Element, 142);
    words(2184);
    await room(502);
    expect(column()).toHaveStyle({ minHeight: '470px' });
    await room(470);
    expect(column()).toHaveStyle({ minHeight: '470px' });
    // The keyboard is up: the buttons are a scroll away, and the words get their 120 px back.
    await room(234);
    expect(column()).toHaveStyle({ minHeight: '542px' });
    await room(502);
    expect(column()).toHaveStyle({ minHeight: '470px' });
  });

  const stand = (node: Element, top: number, height: number): Host =>
    Object.assign(node as Host, { getBoundingClientRect: () => new DOMRect(0, top, 320, height) });
  const standScroller = (node: Element, top: number, height: number, length: number): Host => {
    stand(node.firstElementChild as Element, top, length);
    return Object.assign(stand(node, top, height), { scrollTo: vi.fn() });
  };

  describe('as it opens in a window too short for its words', () => {
    /** Runs `change`, then the frames it asked for. */
    const settle = async (change: () => void | Promise<void>): Promise<void> => {
      const frames: FrameRequestCallback[] = [];
      const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
      await act(async () => change());
      await act(async () => frames.forEach((run) => run(0)));
      held.mockRestore();
    };
    const roomIs = (height: number): Promise<void> =>
      settle(() => handlers(undefined).onLayout({ nativeEvent: { layout: { height } } }));
    const wordsAre = (height: number): Promise<void> =>
      settle(() => handlers('alert-dialog-content').onContentSizeChange(256, height));

    /** A 320 x 300 phone: the column is 234 high, and 542 of it is laid out, with `button` at `top`. */
    const openShort = (props: Partial<AlertDialogProps>, button: 'cancel' | 'confirm', top: number): Host => {
      ask(props);
      return standShort(button, top);
    };
    const standShort = (button: 'cancel' | 'confirm', top: number): Host => {
      stand(part(`${button}-button`), top, 56);
      return standScroller(outer(), 0, 234, 542);
    };
    const measureAll = async (scroller: Host): Promise<void> => {
      const title = screen.queryByTestId('alert-dialog-title');
      if (title) await settle(() => lay(title.parentElement as Element, 280));
      await settle(() => lay(part('actions').parentElement?.parentElement as Element, 142));
      await roomIs(234);
      // The words are what pushes the button out: nothing to do before they are measured.
      expect(scroller.scrollTo).not.toHaveBeenCalled();
      await wordsAre(900);
    };

    it.each([
      ['confirm', undefined, 400, 230],
      ['cancel', 'cancel', 464, 294],
    ] as const)('scrolls the column to the %s that has the focus once the words are measured', async (button, initialFocus, top, y) => {
      const scroller = openShort({ initialFocus }, button, top);
      await waitFor(() => expect(part(`${button}-button`)).toHaveFocus());
      await measureAll(scroller);
      // Its foot, less the 234 in view, plus 8 of air.
      expect(scroller.scrollTo.mock.calls).toEqual([[{ y, animated: false }]]);
    });

    it('does so with no title to measure', async () => {
      const scroller = openShort({ title: undefined }, 'confirm', 400);
      await waitFor(() => expect(part('confirm-button')).toHaveFocus());
      await measureAll(scroller);
      expect(scroller.scrollTo.mock.calls).toEqual([[{ y: 230, animated: false }]]);
    });

    it('moves nothing when the button is in view already, or when none could take the focus', async () => {
      const inView = openShort({}, 'confirm', 100);
      await waitFor(() => expect(part('confirm-button')).toHaveFocus());
      await measureAll(inView);
      expect(inView.scrollTo).not.toHaveBeenCalled();
      cleanup();
      const off = openShort({ confirmDisabled: true }, 'confirm', 400);
      await waitFor(() => expect(paper()).toHaveFocus());
      await measureAll(off);
      expect(off.scrollTo).not.toHaveBeenCalled();
    });

    it('leaves a field that has the focus where it is', async () => {
      const scroller = openShort({ children: <TextInput aria-label="PIN" /> }, 'confirm', 400);
      await waitFor(() => expect(part('confirm-button')).toHaveFocus());
      act(() => TextInput.State.focusTextInput(screen.getByLabelText('PIN') as never));
      await measureAll(scroller);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
    });

    it('is done once open: words or a window that change later keep the place the person scrolled to', async () => {
      const scroller = openShort({}, 'confirm', 400);
      await waitFor(() => expect(part('confirm-button')).toHaveFocus());
      await measureAll(scroller);
      scroller.scrollTo.mockClear();
      await wordsAre(60);
      await wordsAre(1200);
      await roomIs(260);
      await roomIs(200);
      expect(scroller.scrollTo).not.toHaveBeenCalled();
    });

    it('keeps the place the person scrolled to when a title arrives, and scrolls again only as it reopens', async () => {
      const { rerender } = ask({ title: undefined });
      const scroller = standShort('confirm', 400);
      await waitFor(() => expect(part('confirm-button')).toHaveFocus());
      await measureAll(scroller);
      expect(scroller.scrollTo).toHaveBeenCalledTimes(1);
      scroller.scrollTo.mockClear();
      rerender(tree());
      await settle(() => lay(part('title').parentElement as Element, 280));
      expect(scroller.scrollTo).not.toHaveBeenCalled();

      rerender(tree({ open: false }));
      await waitFor(() => expect(screen.queryByTestId('alert-dialog')).not.toBeInTheDocument());
      rerender(tree());
      const again = standShort('confirm', 400);
      await waitFor(() => expect(part('confirm-button')).toHaveFocus());
      await measureAll(again);
      expect(again.scrollTo.mock.calls).toEqual([[{ y: 230, animated: false }]]);
    });

    describe('over a page whose field a device still says has the focus', () => {
      beforeEach(() => {
        // A device keeps it as the button takes the focus; a browser does not.
        vi.spyOn(TextInput.State, 'currentlyFocusedField').mockReturnValue(document.createElement('input') as never);
      });

      it('scrolls to the button all the same', async () => {
        const scroller = openShort({}, 'confirm', 400);
        await waitFor(() => expect(part('confirm-button')).toHaveFocus());
        await measureAll(scroller);
        expect(scroller.scrollTo.mock.calls).toEqual([[{ y: 230, animated: false }]]);
      });

      it('takes the focus itself when the button turns inactive', async () => {
        const { rerender } = ask();
        await waitFor(() => expect(part('confirm-button')).toHaveFocus());
        rerender(tree({ loading: true }));
        await waitFor(() => expect(paper()).toHaveFocus());
      });
    });
  });

  describe('with a field in its words', () => {
    const roomIs = async (height: number): Promise<void> => {
      const frames: FrameRequestCallback[] = [];
      const held = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => frames.push(run));
      await act(async () => handlers(undefined).onLayout({ nativeEvent: { layout: { height } } }));
      await act(async () => frames.forEach((run) => run(0)));
      held.mockRestore();
    };

    it('brings the field the keyboard hid back into view, and moves nothing when it closes', async () => {
      ask({ children: <TextInput aria-label="PIN" /> });
      await roomIs(500);
      const field = stand(screen.getByLabelText('PIN'), 300, 40);
      const inner = standScroller(part('content'), 64, 120, 600);
      const column = standScroller(outer(), 0, 184, 264);
      act(() => TextInput.State.focusTextInput(field as never));
      await roomIs(184);
      // Its foot is 156 under the edge of the words, plus 8 of air.
      expect(inner.scrollTo.mock.calls).toEqual([[{ y: 164, animated: false }]]);
      expect(column.scrollTo).not.toHaveBeenCalled();
      inner.scrollTo.mockClear();
      await roomIs(500);
      expect(inner.scrollTo).not.toHaveBeenCalled();
    });

    it('scrolls the column too when the words themselves are out of the window', async () => {
      ask({ children: <TextInput aria-label="PIN" /> });
      await roomIs(500);
      const field = stand(screen.getByLabelText('PIN'), 130, 40);
      standScroller(part('content'), 64, 120, 120);
      const column = standScroller(outer(), 0, 110, 264);
      act(() => TextInput.State.focusTextInput(field as never));
      await roomIs(110);
      expect(column.scrollTo.mock.calls).toEqual([[{ y: 68, animated: false }]]);
    });
  });
});

describe('AlertDialog (native) at the foot', () => {
  it('stands the layer on the window foot, keeping the room above', () => {
    expect(footLayerStyle(LIGHT, { ...NO_INSETS, top: 59 })).toEqual({
      flex: 1,
      alignItems: 'stretch',
      justifyContent: 'flex-end',
      paddingTop: 67,
    });
  });

  it('squares the bottom corners and keeps off the safe area below', () => {
    expect(footPaperStyle(LIGHT, { ...NO_INSETS, bottom: 34 })).toEqual({
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      paddingBottom: 42,
    });
  });

  it('centres the column at the measure, and clear of the safe area', () => {
    expect(footColumnSides(NO_INSETS, 1280, 480)).toEqual({ paddingLeft: 400, paddingRight: 400 });
    expect(footColumnSides(NO_INSETS, 390, 480)).toEqual({ paddingLeft: 0, paddingRight: 0 });
    expect(footColumnSides({ ...NO_INSETS, left: 59 }, 1280)).toEqual({ paddingLeft: 59, paddingRight: 0 });
  });

  it('stands on the keyboard, and only while it is up', () => {
    expect(footLiftStyle(LIGHT, NO_INSETS, 0)).toBeNull();
    expect(footLiftStyle(LIGHT, { ...NO_INSETS, top: 59 }, 300)).toEqual({ paddingTop: 67, paddingBottom: 300 });
  });

  it('draws the paper across the foot when asked', () => {
    render(<AlertDialog open title="Sair?" placement="foot" />);
    const paper = screen.getByTestId('alert-dialog');
    expect(getComputedStyle(paper).borderBottomLeftRadius).toBe('0px');
    expect(getComputedStyle(paper).maxWidth).not.toBe('536px');
  });

  it('hands the window foot to the layer and the column sides to the scrolled content', () => {
    render(
      <SafeAreaInsetsContext.Provider value={{ ...NO_INSETS, left: 59 }}>
        <AlertDialog open title="Sair?" placement="foot" />
      </SafeAreaInsetsContext.Provider>,
    );
    const columns = vi.mocked(ScrollView).mock.calls.flatMap(([props]) => [props.contentContainerStyle].flat());
    expect(columns).toContainEqual({ paddingLeft: 59, paddingRight: 0 });
    const around = (node: HTMLElement | null): HTMLElement[] => (node ? [node, ...around(node.parentElement)] : []);
    expect(around(paper().parentElement).map((node) => getComputedStyle(node).justifyContent)).toContain('flex-end');
  });

  it('keeps the scrolled content to the measure it is given', () => {
    vi.mocked(ScrollView).mockClear();
    ask({ placement: 'foot', contentMaxWidth: 480 });
    const columns = vi.mocked(ScrollView).mock.calls.flatMap(([props]) => [props.contentContainerStyle].flat());
    expect(columns).toContainEqual({ paddingLeft: 400, paddingRight: 400 });
  });

  it('stands the rendered paper on the keyboard', async () => {
    const listeners = new Map<string, (event: KeyboardEvent) => void>();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener);
      return { remove: () => listeners.delete(name) } as unknown as EmitterSubscription;
    });
    ask({ placement: 'foot' });
    await lay(layer(), 640);
    const endCoordinates = { screenX: 0, screenY: 340, width: 320, height: 300 };
    act(() => listeners.get('keyboardDidShow')?.({ endCoordinates } as KeyboardEvent));
    await waitFor(() => expect(layer()).toHaveStyle({ paddingBottom: '300px', paddingTop: '8px' }));
  });

  it.each([
    ['foot', '67px'],
    ['center', '8px'],
  ] as const)('keeps the X of a %s paper %s from its right side, with side insets', (placement, right) => {
    render(
      <SafeAreaInsetsContext.Provider value={{ ...NO_INSETS, left: 59, right: 59 }}>
        <AlertDialog open title={TITLE} placement={placement} />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(part('close-button').parentElement).toHaveStyle({ right });
  });
});
