import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nManager, Platform, Text, View } from 'react-native';

import { Box } from './Box.native';
import { splitStylePadding, yieldToStylePadding } from './box-padding.native';
import { resolveBoxLayout, splitScrollLayout } from './box-layout';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

afterEach(() => { vi.unstubAllGlobals(); });

describe('Box (native)', () => {
  it('turns spacing units into px on the theme scale', () => {
    expect(resolveBoxLayout({ p: 2 }, theme)).toEqual({
      paddingTop: 16,
      paddingRight: 16,
      paddingBottom: 16,
      paddingLeft: 16,
    });
    expect(resolveBoxLayout({ px: 1, pt: 0.5, m: 3, mb: 0 }, theme)).toEqual({
      paddingTop: 4,
      paddingRight: 8,
      paddingLeft: 8,
      marginTop: 24,
      marginRight: 24,
      marginBottom: 0,
      marginLeft: 24,
    });
  });

  it('becomes a flex container only when a layout prop asks', () => {
    expect(resolveBoxLayout({}, theme)).toEqual({});
    expect(resolveBoxLayout({ gap: 1 }, theme)).toEqual({ display: 'flex', flexDirection: 'column', gap: 8 });
    expect(resolveBoxLayout({ direction: 'row', align: 'center', justify: 'between', wrap: true }, theme)).toEqual({
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
    });
  });

  it.each([
    ['start', 'flex-start'],
    ['center', 'center'],
    ['end', 'flex-end'],
    ['between', 'space-between'],
    ['around', 'space-around'],
    ['evenly', 'space-evenly'],
  ] as const)('justify="%s" is %s', (justify, drawn) => {
    expect(resolveBoxLayout({ justify }, theme).justifyContent).toBe(drawn);
  });

  it('takes a corner in px between the scale\'s steps', () => {
    expect(resolveBoxLayout({ radius: 12 }, theme)).toEqual({ borderRadius: 12 });
  });

  it('paints surfaces, palette slots, radii and a divider border', () => {
    expect(resolveBoxLayout({ bg: 'paper', radius: 'lg', bordered: true }, theme)).toEqual({
      backgroundColor: theme.palette.background.paper,
      borderRadius: 8,
      borderWidth: 1,
      borderStyle: 'solid',
      borderColor: theme.palette.divider,
    });
    expect(resolveBoxLayout({ bordered: 'top' }, theme)).toEqual({
      borderWidth: 0,
      borderTopWidth: 1,
      borderStyle: 'solid',
      borderColor: theme.palette.divider,
    });
    expect(resolveBoxLayout({ bg: 'primary' }, theme).backgroundColor).toBe(theme.palette.primary.main);
    expect(resolveBoxLayout({ bg: 'transparent' }, theme).backgroundColor).toBe('transparent');
    // The native theme has no named surfaces: raised paints paper, sunken the page.
    const twoTone = createUiTheme({ palette: { background: { default: '#eeeeee', paper: '#ffffff' } } });
    expect(resolveBoxLayout({ bg: 'raised' }, twoTone).backgroundColor).toBe('#ffffff');
    expect(resolveBoxLayout({ bg: 'sunken' }, twoTone).backgroundColor).toBe('#eeeeee');
  });

  it('draws the bottom edge alone for bordered="bottom"', () => {
    expect(resolveBoxLayout({ bordered: 'bottom' }, theme)).toEqual({
      borderWidth: 0,
      borderBottomWidth: 1,
      borderStyle: 'solid',
      borderColor: theme.palette.divider,
    });
  });

  it('washes a role, or the body ink, at its alpha, over any bg', () => {
    expect(resolveBoxLayout({ tint: { color: 'danger', alpha: 0.15 } }, theme).backgroundColor).toBe(
      alpha(theme.palette.danger.main, 0.15),
    );
    expect(resolveBoxLayout({ tint: { color: 'text', alpha: 0.08 } }, theme).backgroundColor).toBe(
      alpha(theme.palette.text.primary, 0.08),
    );
    expect(resolveBoxLayout({ bg: 'paper', tint: { color: 'warning', alpha: 0.18 } }, theme).backgroundColor).toBe(
      alpha(theme.palette.warning.main, 0.18),
    );
  });

  it('writes all three flex-item longhands or none, so Yoga shrinks as the web does', () => {
    expect(resolveBoxLayout({ flex: 1 }, theme)).toEqual({ flex: 1 });
    expect(resolveBoxLayout({ grow: 1, shrink: 0, basis: 'auto' }, theme)).toEqual({
      flexGrow: 1,
      flexShrink: 0,
      flexBasis: 'auto',
    });
    // Unset longhands take CSS's initial values; `flex` gives way to them.
    expect(resolveBoxLayout({ flex: 1, basis: 250, minHeight: 152 }, theme)).toEqual({
      flexGrow: 0,
      flexShrink: 1,
      flexBasis: 250,
      minHeight: 152,
    });
    expect(resolveBoxLayout({ minHeight: 0 }, theme)).toEqual({ minHeight: 0 });
  });

  it('gives each axis its own gap and floor, and names the grid area for the web alone', () => {
    expect(resolveBoxLayout({ direction: 'row', wrap: true, rowGap: 0.75, columnGap: 1.5 }, theme)).toEqual({
      display: 'flex',
      flexDirection: 'row',
      flexWrap: 'wrap',
      rowGap: 6,
      columnGap: 12,
    });
    expect(resolveBoxLayout({ minWidth: 0, area: 'code' }, theme)).toEqual({ minWidth: 0, gridArea: 'code' });
    render(<Box dataTestId="cell" area="code" minWidth={0} columnGap={1} />);
    const cell = screen.getByTestId('cell');
    expect(cell).toHaveStyle({ minWidth: '0px', columnGap: '8px', display: 'flex' });
    expect(cell.style.gridArea).toBe('');
  });

  it('splits a scrolling box: the box sizes and paints, the content arranges', () => {
    const resolved = resolveBoxLayout(
      { p: 1, direction: 'row', align: 'center', gap: 1, grow: 1, minHeight: 0, m: 1, bg: 'paper' },
      theme,
    );
    expect(splitScrollLayout(resolved)).toEqual({
      box: {
        marginTop: 8,
        marginRight: 8,
        marginBottom: 8,
        marginLeft: 8,
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 'auto',
        minHeight: 0,
        backgroundColor: theme.palette.background.paper,
      },
      content: {
        paddingTop: 8,
        paddingRight: 8,
        paddingBottom: 8,
        paddingLeft: 8,
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      },
    });
  });

  it('puts a vertical ScrollView inside a scrolling box, with the layout split across the two', () => {
    render(
      <Box dataTestId="body" scroll height={80} p={1} gap={1} align="center" style={{ marginTop: 2 }}>
        <Box testID="tall" height={200} />
      </Box>,
    );
    const body = screen.getByTestId('body');
    const viewport = screen.getByTestId('body-viewport');
    expect(body).toHaveStyle({ height: '80px', marginTop: '2px' });
    expect(body).not.toHaveStyle({ paddingTop: '8px' });
    expect(viewport.parentElement).toBe(body);
    expect(viewport).toHaveStyle({ overflowY: 'auto', overflowX: 'hidden' });
    // An auto basis, not 0: a box with no height of its own takes its content's.
    expect(viewport).toHaveStyle({ flexBasis: 'auto', flexGrow: '1', flexShrink: '1', minHeight: '0px' });
    const content = screen.getByTestId('tall').parentElement!;
    expect(content).toHaveStyle({ paddingTop: '8px', gap: '8px', alignItems: 'center', flexGrow: '1' });
    expect(body).not.toHaveAttribute('scroll');
  });

  it('renders a View with the resolved style and the test id', () => {
    render(
      <Box dataTestId="card" p={1} bg="primary" width="50%">
        <Box testID="inner" />
      </Box>,
    );
    const card = screen.getByTestId('card');
    expect(card).toHaveStyle({ paddingTop: '8px', backgroundColor: 'rgb(99, 102, 241)', width: '50%' });
    expect(screen.getByTestId('inner')).toBeInTheDocument();
  });

  it('lets a caller style win over the resolved layout', () => {
    render(<Box dataTestId="s" p={1} style={{ paddingTop: 1 }} />);
    expect(screen.getByTestId('s')).toHaveStyle({ paddingTop: '1px', paddingLeft: '8px' });
  });

  it('reads a host spacing unit from the provider', () => {
    render(
      <UiProvider theme={{ spacingUnit: 4 }}>
        <Box dataTestId="u" p={2} />
      </UiProvider>,
    );
    expect(screen.getByTestId('u')).toHaveStyle({ paddingTop: '8px' });
  });

  it('draws inert as the web does: dimmed, untouchable, announced as disabled', () => {
    render(<Box inert dataTestId="gated" p={1} />);
    const gated = screen.getByTestId('gated');
    expect(gated).toHaveStyle({ opacity: '0.38', pointerEvents: 'none', paddingTop: '8px' });
    expect(gated).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps an inert scrolling box untouchable on the outer view', () => {
    render(<Box inert scroll dataTestId="gs" />);
    expect(screen.getByTestId('gs')).toHaveStyle({ pointerEvents: 'none' });
    expect(screen.getByTestId('gs-viewport')).toBeInTheDocument();
  });
  it('focusable: is focusable from code through its ref, and no Tab stop', () => {
    const ref = React.createRef<View>();
    render(
      <Box ref={ref} focusable dataTestId="target">
        <Text>Não foi possível salvar.</Text>
      </Box>,
    );
    const target = screen.getByTestId('target');
    expect(target).toHaveAttribute('tabindex', '-1');
    // react-native-web's View is the DOM node, so `ref.current.focus()` is the element's own; a
    // tabindex of -1 is what lets it take that focus. The real focus is proven in a browser by the
    // `Layout/Box/Tests` "Focus Target" story, in both Storybooks.
    expect(ref.current).toBe(target);
  });

  it('focusable adds nothing when it is off', () => {
    render(<Box dataTestId="plain" />);
    expect(screen.getByTestId('plain')).not.toHaveAttribute('tabindex');
  });
});

/** A rounded scroller clips to its corner, as the web's `overflow: auto` does (FUT-8111). */
describe('Box (native), scroll', () => {
  const realOs = Platform.OS;
  const onPlatform = (os: typeof Platform.OS): void => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
  };
  afterEach(() => onPlatform(realOs));

  const draw = (element: React.ReactElement): { box: HTMLElement; scroller: HTMLElement } => {
    render(element);
    return { box: screen.getByTestId('s'), scroller: screen.getByTestId('s-viewport') };
  };

  it.each([
    ['px', <Box key="px" scroll radius={24} dataTestId="s" />, '24px'],
    ['a step of the scale', <Box key="step" scroll radius="md" dataTestId="s" />, `${theme.radius.md}px`],
    ['a multiple', <Box key="x" scroll radius="1.5x" dataTestId="s" />, `${theme.radius.md * 1.5}px`],
    ['kept at its end', <Box key="end" scroll="end" radius={24} dataTestId="s" />, '24px'],
    ['under a padding no browser draws', <Box key="auto" scroll radius={24} style={{ padding: 'auto' as `${number}%` }} dataTestId="s" />, '24px'],
    ['the style\'s own', <Box key="style" scroll style={{ borderRadius: 24 }} dataTestId="s" />, '24px'],
    ['inside its border', <Box key="border" scroll radius={24} bordered dataTestId="s" />, '23px'],
    ['never below 0', <Box key="thick" scroll radius={4} style={{ borderWidth: 8 }} dataTestId="s" />, '0px'],
  ])('clips the content to its corner: %s', (_name, element, radius) => {
    const { scroller } = draw(element);
    expect(scroller).toHaveStyle({ borderTopLeftRadius: radius, borderBottomRightRadius: radius, overflowX: 'hidden' });
  });

  it('gives the scroller each corner less its own sides', () => {
    const { scroller } = draw(
      <Box scroll style={{ borderTopLeftRadius: 24, borderBottomEndRadius: 12, borderTopWidth: 2, borderLeftWidth: 4, borderBottomWidth: 3, borderRightWidth: 3 }} dataTestId="s" />,
    );
    expect(scroller.style.borderTopLeftRadius).toBe('22px');
    expect(scroller.style.borderBottomRightRadius).toBe('9px');
    expect(scroller.style.borderTopRightRadius).toBe('');
  });

  it('gives four different corners each their own', () => {
    const style = { borderTopLeftRadius: 4, borderTopRightRadius: 8, borderBottomLeftRadius: 12, borderBottomRightRadius: 16 };
    const { scroller } = draw(<Box scroll style={style} dataTestId="s" />);
    expect(scroller).toHaveStyle({
      borderTopLeftRadius: '4px',
      borderTopRightRadius: '8px',
      borderBottomLeftRadius: '12px',
      borderBottomRightRadius: '16px',
    });
  });

  it.each([
    ['borderTopStartRadius', 'borderTopLeftRadius'],
    ['borderStartStartRadius', 'borderTopLeftRadius'],
    ['borderTopEndRadius', 'borderTopRightRadius'],
    ['borderStartEndRadius', 'borderTopRightRadius'],
    ['borderBottomStartRadius', 'borderBottomLeftRadius'],
    ['borderEndStartRadius', 'borderBottomLeftRadius'],
    ['borderBottomEndRadius', 'borderBottomRightRadius'],
    ['borderEndEndRadius', 'borderBottomRightRadius'],
  ] as const)('reads the logical %s as %s, over the radius of all four', (logical, physical) => {
    const { scroller } = draw(<Box scroll radius={24} style={{ [logical]: 6 }} dataTestId="s" />);
    expect(scroller.style[physical]).toBe('6px');
  });

  it('takes a side\'s own border width, a 0 included, over the width of all four', () => {
    const style = { borderWidth: 4, borderTopWidth: 0, borderLeftWidth: 0 };
    const { scroller } = draw(<Box scroll radius={24} style={style} dataTestId="s" />);
    expect(scroller).toHaveStyle({
      borderTopLeftRadius: '24px',
      // One side of the corner with no border: the lesser width, the inline one here, is what is taken off.
      borderBottomLeftRadius: '24px',
      borderBottomRightRadius: '20px',
    });
  });

  it('keeps the box\'s own corner for a multiple', () => {
    const { box } = draw(<Box scroll radius="1.5x" dataTestId="s" />);
    expect(box).toHaveStyle({ borderTopLeftRadius: `${theme.radius.md * 1.5}px` });
  });

  it.each([
    ['with no radius', <Box key="none" scroll bordered dataTestId="s" />],
    ['with a radius of 0', <Box key="zero" scroll radius={0} dataTestId="s" />],
    ['with a bare number string as padding', <Box key="bare" scroll radius={24} style={{ padding: '16' as `${number}%` }} dataTestId="s" />],
  ])('leaves the scroller of a box %s square', (_name, element) => {
    expect(draw(element).scroller.style.borderTopLeftRadius).toBe('');
  });

  it('lets the caller\'s style win over the corner and the clip', () => {
    const { box, scroller } = draw(<Box scroll radius={24} m={1} style={{ borderRadius: 4, marginTop: 2 }} dataTestId="s" />);
    expect(box).toHaveStyle({ borderTopLeftRadius: '4px', marginTop: '2px', marginLeft: '8px' });
    expect(scroller).toHaveStyle({ borderTopLeftRadius: '4px' });
  });

  it('asks for no clip when the caller\'s style sets overflow visible', () => {
    const { box, scroller } = draw(<Box scroll radius={24} style={{ overflow: 'visible' }} dataTestId="s" />);
    expect(box.style.overflowY).toBe('visible');
    expect(scroller.style.borderTopLeftRadius).toBe('');
  });

  // Android's corner setter for a ScrollView takes a number: a string there throws.
  it.each(['ios', 'android', 'web'] as const)('on %s, leaves the scroller square for a percentage, which the box keeps', (os) => {
    onPlatform(os);
    for (const element of [
      <Box key="prop" scroll radius="50%" dataTestId="s" />,
      <Box key="style" scroll style={{ borderRadius: '50%' }} dataTestId="s" />,
      <Box key="corner" scroll style={{ borderTopLeftRadius: '50%' }} dataTestId="s" />,
    ]) {
      const { box, scroller } = draw(element);
      expect(box).toHaveStyle({ borderTopLeftRadius: '50%' });
      expect(scroller.style.borderTopLeftRadius).toBe('');
      cleanup();
    }
  });

  // The scroller's focus ring is drawn outside it: a clip on the box around it would cut the ring away.
  it.each(['ios', 'android', 'web'] as const)('on %s, clips at the scroller and never at the box, with and without a shadow', (os) => {
    onPlatform(os);
    for (const style of [undefined, { shadowOpacity: 0 }, { shadowOpacity: 0.3, shadowRadius: 4 }]) {
      const { box, scroller } = draw(<Box scroll radius={24} androidElevation={8} style={style} dataTestId="s" />);
      expect(scroller).toHaveStyle({ borderTopLeftRadius: '24px', overflowX: 'hidden' });
      expect(box).toHaveStyle({ borderTopLeftRadius: '24px' });
      expect(box.style.overflowX).toBe('');
      expect(box.style.overflowY).toBe('');
      cleanup();
    }
  });

  // On the web a padded scroller clips at its border, so the padding never cuts the content.
  it.each([
    ['paddingHorizontal 16', { paddingHorizontal: 16 }, { paddingLeft: '16px', paddingRight: '16px' }],
    ['paddingHorizontal 8', { paddingHorizontal: 8 }, { paddingLeft: '8px', paddingRight: '8px' }],
    ['paddingLeft and paddingRight 16', { paddingLeft: 16, paddingRight: 16 }, { paddingLeft: '16px', paddingRight: '16px' }],
    ['paddingTop 16 alone', { paddingTop: 16 }, { paddingTop: '16px' }],
    ['padding 4', { padding: 4 }, { paddingTop: '4px', paddingLeft: '4px' }],
    ['padding 8', { padding: 8 }, { paddingTop: '8px', paddingLeft: '8px' }],
  ])('puts a style\'s %s around the content, and keeps the scroller\'s corner', (_name, style, padded) => {
    const { box, scroller } = draw(<Box scroll radius={24} style={{ ...style, marginTop: 2 }} dataTestId="s" />);
    expect(scroller).toHaveStyle({ borderTopLeftRadius: '24px', borderBottomRightRadius: '24px' });
    expect(scroller.firstElementChild).toHaveStyle(padded);
    expect(box).toHaveStyle({ marginTop: '2px' });
    expect(box.style.paddingLeft).toBe('');
    expect(box.style.paddingTop).toBe('');
  });

  it('lets a style\'s padding win over the p prop around the content', () => {
    const { scroller } = draw(<Box scroll p={1} style={{ paddingTop: 1 }} dataTestId="s" />);
    expect(scroller.firstElementChild).toHaveStyle({ paddingTop: '1px', paddingLeft: '8px' });
  });

  /** `I18nManager.doLeftAndRightSwapInRTL`, which react-native-web leaves unset. */
  const swapping = (swap: boolean, check: () => void) => {
    const manager = I18nManager as { doLeftAndRightSwapInRTL?: boolean };
    const before = manager.doLeftAndRightSwapInRTL;
    manager.doLeftAndRightSwapInRTL = swap;
    try {
      check();
    } finally {
      manager.doLeftAndRightSwapInRTL = before;
    }
  };

  // Asserted on the returned keys: jsdom lets a shorthand beat a longhand, which Yoga does not.
  const P = { paddingTop: 8, paddingRight: 8, paddingBottom: 8, paddingLeft: 8 };
  const DOWN = { paddingTop: 8, paddingBottom: 8 };
  const ACROSS = { paddingRight: 8, paddingLeft: 8 };
  const EQUAL = { ...DOWN, paddingHorizontal: 8 };
  it.each([
    ['padding', {}],
    ['paddingHorizontal', DOWN],
    ['paddingInline', DOWN],
    ['paddingVertical', ACROSS],
    ['paddingBlock', ACROSS],
    ['paddingTop', { ...ACROSS, paddingBottom: 8 }],
    ['paddingBlockStart', { ...ACROSS, paddingBottom: 8 }],
    ['paddingBottom', { ...ACROSS, paddingTop: 8 }],
    ['paddingBlockEnd', { ...ACROSS, paddingTop: 8 }],
    ['paddingLeft', { ...DOWN, paddingRight: 8 }],
    ['paddingRight', { ...DOWN, paddingLeft: 8 }],
    ['paddingStart', EQUAL],
    ['paddingEnd', EQUAL],
    ['paddingInlineStart', EQUAL],
    ['paddingInlineEnd', EQUAL],
  ] as const)('gives the content what p keeps beside a style\'s %s', (key, kept) => {
    expect(yieldToStylePadding(P, { [key]: 2 })).toEqual(kept);
  });

  it.each([
    [true, { paddingStart: 8, paddingEnd: 16 }],
    [false, { paddingLeft: 8, paddingRight: 16 }],
  ] as const)('names unequal left and right props for a logical key as the swap being %s reads them', (swap, named) => {
    swapping(swap, () => expect(yieldToStylePadding({ paddingLeft: 8, paddingRight: 16 }, { paddingStart: 2 })).toEqual(named));
  });

  it('drops an unset style padding key', () => {
    expect(splitStylePadding({ paddingLeft: null as unknown as number, paddingRight: undefined }).padding).toEqual({});
  });

  const contentSides = (element: React.ReactElement): string => {
    const style = getComputedStyle(draw(element).scroller.firstElementChild as HTMLElement);
    return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].join(' ');
  };

  // In Yoga a longhand beats a shorthand, so the `p` props' longhands give way to the style (FUT-8210). Sides: top right bottom left.
  it.each([
    ['padding', { padding: 24 }, '24px 24px 24px 24px'],
    ['paddingHorizontal', { paddingHorizontal: 24 }, '8px 24px 8px 24px'],
    ['paddingInline', { paddingInline: 24 }, '8px 24px 8px 24px'],
    ['paddingVertical', { paddingVertical: 24 }, '24px 8px 24px 8px'],
    ['paddingBlock', { paddingBlock: 24 }, '24px 8px 24px 8px'],
    ['paddingBlockEnd', { paddingBlockEnd: 2 }, '8px 8px 2px 8px'],
    ['its own longhands over its padding', { padding: 24, paddingTop: 2, paddingLeft: 3 }, '2px 24px 24px 3px'],
    ['its paddingBlockStart over its paddingVertical', { paddingVertical: 24, paddingBlockStart: 2 }, '2px 8px 24px 8px'],
    ['a paddingHorizontal of 0', { paddingHorizontal: 0 }, '8px 0px 8px 0px'],
    ['and keeps p under an unset paddingTop', { paddingTop: undefined }, '8px 8px 8px 8px'],
  ] satisfies Array<[string, React.ComponentProps<typeof Box>['style'], string]>)('lets the style win over p around the content: %s', (_name, style, sides) => {
    expect(contentSides(<Box scroll p={1} style={style} dataTestId="s" />)).toBe(sides);
  });

  it.each([
    ['px', <Box key="x" scroll px={1} style={{ paddingHorizontal: 24 }} dataTestId="s" />, '0px 24px 0px 24px'],
    ['py', <Box key="y" scroll py={1} style={{ padding: 24 }} dataTestId="s" />, '24px 24px 24px 24px'],
    ['pl and pr', <Box key="lr" scroll pl={1} pr={2} style={{ paddingInline: 24 }} dataTestId="s" />, '0px 24px 0px 24px'],
  ])('lets a style\'s shorthand win over %s', (_name, element, sides) => {
    expect(contentSides(element)).toBe(sides);
  });

  // react-native-web places a logical side by the direction of the tree.
  it.each([
    ['paddingStart', { paddingStart: 2 }, '8px 8px 8px 2px', '8px 2px 8px 8px'],
    ['paddingEnd', { paddingEnd: 2 }, '8px 2px 8px 8px', '8px 8px 8px 2px'],
    ['paddingInlineStart', { paddingInlineStart: 2 }, '8px 8px 8px 2px', '8px 2px 8px 8px'],
    ['paddingInlineEnd', { paddingInlineEnd: 2 }, '8px 2px 8px 8px', '8px 8px 8px 2px'],
    ['paddingStart over its paddingHorizontal', { paddingHorizontal: 24, paddingStart: 2 }, '8px 24px 8px 2px', '8px 2px 8px 24px'],
  ] satisfies Array<[string, React.ComponentProps<typeof Box>['style'], string, string]>)('puts a style\'s %s on its own side, left to right and right to left', (_name, style, ltr, rtl) => {
    expect(contentSides(<Box scroll p={1} style={style} dataTestId="s" />)).toBe(ltr);
    cleanup();
    const inRtl = <View {...{ dir: 'rtl' }}><Box scroll p={1} style={style} dataTestId="s" /></View>;
    expect(contentSides(inRtl)).toBe(rtl);
  });

  it('keeps a style\'s physical side beside its logical one', () => {
    swapping(true, () => expect(contentSides(<Box scroll p={1} style={{ paddingLeft: 3, paddingEnd: 5 }} dataTestId="s" />)).toBe('8px 5px 8px 3px'));
  });

  it('keeps unequal left and right props apart beside a logical key, where React Native swaps them', () => {
    swapping(true, () => expect(contentSides(<Box scroll pl={1} pr={2} style={{ paddingStart: 4 }} dataTestId="s" />)).toBe('0px 16px 0px 4px'));
  });

  // Unequal p sides, or a physical side beside a logical one, show a lost or misplaced side. Sides: top right bottom left.
  const INSIDE = [
    ['a logical start beside pl and pr', { pl: 1, pr: 2 }, { paddingInlineStart: 24 }],
    ['a logical end beside pl and pr', { pl: 1, pr: 2 }, { paddingInlineEnd: 24 }],
    ['a physical left beside a logical end', { p: 1 }, { paddingLeft: 4, paddingInlineEnd: 12 }],
  ] as const;
  const bothWays = (props: (typeof INSIDE)[number][1], style: (typeof INSIDE)[number][2]) => {
    const box = <Box scroll {...props} style={style} dataTestId="s" />;
    const ltr = contentSides(box);
    cleanup();
    return [ltr, contentSides(<View {...{ dir: 'rtl' }}>{box}</View>)];
  };

  it.each([
    [false, ...INSIDE[0], ['0px 16px 0px 24px', '0px 24px 0px 8px']],
    [false, ...INSIDE[1], ['0px 24px 0px 8px', '0px 16px 0px 24px']],
    [false, ...INSIDE[2], ['8px 12px 8px 4px', '8px 8px 8px 4px']],
    [true, ...INSIDE[0], ['0px 16px 0px 24px', '0px 24px 0px 16px']],
    [true, ...INSIDE[1], ['0px 24px 0px 8px', '0px 8px 0px 24px']],
    [true, ...INSIDE[2], ['8px 12px 8px 4px', '8px 0px 8px 4px']],
  ] as const)('with the swap %s, keeps %s on its sides both ways', (swap, _name, props, style, sides) => {
    swapping(swap, () => expect(bothWays(props, style)).toEqual(sides));
  });

  it.each([
    ['logical widths', { borderStartWidth: 8, borderEndWidth: 8 }, '16px', '16px'],
    ['a logical width over the width of all four', { borderWidth: 12, borderStartWidth: 8, borderEndWidth: 4 }, '16px', '20px'],
    ['a physical width over the logical one', { borderStartWidth: 8, borderLeftWidth: 2, borderEndWidth: 8, borderRightWidth: 4 }, '22px', '20px'],
  ])('takes %s off the scroller\'s corner', (_name, widths, left, right) => {
    const style = { borderRadius: 24, borderTopWidth: 12, borderBottomWidth: 12, ...widths };
    const { scroller } = draw(<Box scroll style={style} dataTestId="s" />);
    expect([scroller.style.borderTopLeftRadius, scroller.style.borderTopRightRadius]).toEqual([left, right]);
  });

  // Inside the box, a percentage would be a share of the box instead of its parent.
  it.each([
    ['padding 10%', { padding: '10%' }, { paddingTop: '10%', paddingLeft: '10%' }],
    ['paddingHorizontal 5%', { paddingHorizontal: '5%' }, { paddingLeft: '5%', paddingRight: '5%' }],
  ] as const)('leaves a style\'s %s on the box, where main has it', (_name, style, padded) => {
    const { box, scroller } = draw(<Box scroll style={style} dataTestId="s" />);
    expect(box).toHaveStyle(padded);
    expect((scroller.firstElementChild as HTMLElement).style.paddingLeft).toBe('0px');
  });

  it.each([
    ['a percentage with a number side', { padding: '10%', paddingLeft: 16 }],
    ['a number with a percentage side', { padding: 16, paddingLeft: '10%' }],
  ] as const)('pads %s as a box without scroll does', (_name, style) => {
    const sides = (element: HTMLElement) => [element.style.paddingTop, element.style.paddingRight, element.style.paddingBottom, element.style.paddingLeft];
    render(<Box style={style} dataTestId="still" />);
    const { box, scroller } = draw(<Box scroll style={style} dataTestId="s" />);
    expect(sides(box)).toEqual(sides(screen.getByTestId('still')));
    expect(sides(scroller.firstElementChild as HTMLElement).join('')).toMatch(/^(0px)*$/u);
  });

  it('adds no p to a style padding in px, on the box or inside it', () => {
    const style = { padding: '24px' } as unknown as React.ComponentProps<typeof Box>['style'];
    expect(contentSides(<Box scroll p={1} style={style} dataTestId="s" />)).toBe('0px 0px 0px 0px');
    cleanup();
    expect(draw(<Box scroll p={1} style={style} dataTestId="s" />).box).toHaveStyle({ paddingTop: '24px', paddingLeft: '24px' });
  });

  it('still moves a number padding in when another style value is a string', () => {
    const { box, scroller } = draw(<Box scroll style={{ paddingLeft: 16, backgroundColor: 'rgb(1, 2, 3)' }} dataTestId="s" />);
    expect(scroller.firstElementChild).toHaveStyle({ paddingLeft: '16px' });
    expect(box.style.paddingLeft).toBe('');
  });

  it.each([
    ['as one object', { marginTop: 2, backgroundColor: 'rgb(1, 2, 3)', padding: '10%' }],
    ['in an array', [{ marginTop: 2, backgroundColor: 'rgb(1, 2, 3)' }, { padding: '10%' }]],
  ] satisfies Array<[string, React.ComponentProps<typeof Box>['style']]>)('keeps the whole style, %s, on a box with a percentage padding', (_name, style) => {
    const { box } = draw(<Box scroll style={style} dataTestId="s" />);
    expect(box).toHaveStyle({ paddingTop: '10%', marginTop: '2px', backgroundColor: 'rgb(1, 2, 3)' });
  });

  // A browser discards a padding that is no CSS length ('auto', or a bare '16', which only a device reads, as 16),
  // so such a value takes nothing from `p`: it stays on the box, as on main. The types refuse the last three.
  it.each([
    ['auto', '8px 8px 8px 8px'],
    ['16', '8px 8px 8px 8px'],
    ['0', '0px 0px 0px 0px'],
    ['10%', '0px 0px 0px 0px'],
    ['2em', '0px 0px 0px 0px'],
    ['4px 8px', '8px 8px 8px 8px'],
    ['calc(4px + 1%)', '0px 0px 0px 0px'],
  ])('takes p away under a padding of \'%s\' only where a browser draws it', (value, sides) => {
    const style = { padding: value as `${number}%` };
    expect(contentSides(<Box scroll p={1} style={style} dataTestId="s" />)).toBe(sides);
  });

  // Without a browser to ask (a device, this runner) the string's shape answers; with one, `CSS.supports` does.
  it.each([
    ['4px 8px', false, false],
    ['10px 20px', false, false],
    ['calc(4px) calc(8px)', false, false],
    ['1e1%', true, true],
    ['0.0', true, true],
    ['-0', true, true],
    ['CALC(1px)', true, true],
    ['inherit', false, true],
    ['10foo', true, false],
    [' 10px ', true, true],
    ['+10px', true, true],
    ['.5em', true, true],
    ['10PX', true, true],
  ])('reads the padding \'%s\' as drawn: %s by its shape, %s by the browser\'s answer', (value, byShape, byBrowser) => {
    const style = { padding: value as `${number}%` };
    const sides = (drawn: boolean) => (drawn ? '0px 0px 0px 0px' : '8px 8px 8px 8px');
    expect(contentSides(<Box scroll p={1} style={style} dataTestId="s" />)).toBe(sides(byShape));
    cleanup();
    vi.stubGlobal('CSS', { supports: (property: string) => property === 'padding-left' && byBrowser });
    expect(contentSides(<Box scroll p={1} style={style} dataTestId="s" />)).toBe(sides(byBrowser));
  });

  it('keeps a string no browser draws on the box, with the rest of the style', () => {
    expect(splitStylePadding({ marginTop: 2, padding: '16' as `${number}%` }).around).toEqual({ marginTop: 2, padding: '16' });
  });

  it('keeps p under a padding of \'auto\' beside pl and pr, and under \'auto\' on one side of numbers', () => {
    expect(contentSides(<Box scroll pl={1} pr={2} style={{ padding: 'auto' }} dataTestId="s" />)).toBe('0px 16px 0px 8px');
    cleanup();
    expect(contentSides(<Box scroll p={1} style={{ paddingTop: 2, paddingLeft: 'auto' }} dataTestId="s" />)).toBe('2px 8px 8px 8px');
  });

  // The style's padding is on the box and p on the content, so p gives way there by a 0 on each of the style's sides.
  it.each([
    ['padding', { padding: 24, paddingLeft: '10%' }, '0px 0px 0px 0px'],
    ['paddingTop', { paddingTop: '10%' }, '0px 8px 8px 8px'],
    ['paddingStart', { paddingStart: '10%' }, '8px 8px 8px 0px'],
  ] as const)('takes p off the sides a percentage style\'s %s covers', (_name, style, sides) => {
    expect(contentSides(<Box scroll p={1} style={style} dataTestId="s" />)).toBe(sides);
  });

  it('leaves the scroller square when the padding stays on the box, away from its border', () => {
    const { box, scroller } = draw(<Box scroll radius={24} style={{ padding: '10%' }} dataTestId="s" />);
    expect(box).toHaveStyle({ borderTopLeftRadius: '24px' });
    expect(scroller.style.borderTopLeftRadius).toBe('');
  });

  // A class painted first would lose to a later one, whichever is the longhand: so both stay inline, `gap` first.
  // jsdom expands no `gap`, so the computed pair cannot show which wins; the inline order does.
  it.each([
    ['columnGap', 1.25, { columnGap: 5 }, {}, '10px', 'column-gap 40px'],
    ['rowGap', 1.5, { rowGap: 6 }, {}, '12px', 'row-gap 48px'],
    ['columnGap in a grid', 1.75, { columnGap: 7 }, { columns: 3 }, '14px', 'column-gap 56px'],
    ['rowGap in a grid', 2.25, { rowGap: 9 }, { columns: 3 }, '18px', 'row-gap 72px'],
  ])('lets %s win over gap on a scroller', (_name, gap, longhand, grid, all, one) => {
    render(<Box scroll {...longhand} {...grid} dataTestId="first" />);
    const { scroller } = draw(<Box scroll gap={gap} {...longhand} {...grid} dataTestId="s" />);
    // The content container, or for a grid the measured View inside it.
    const inline = (scroller.querySelector('[style*="gap"]') as HTMLElement).style.cssText;
    const written = [...inline.matchAll(/(?<![a-z])(gap|row-gap|column-gap): ([^;]+)/gu)].map(([, name, value]) => `${name} ${value}`);
    expect([written[0], written.filter((entry) => entry === one)]).toEqual([`gap ${all}`, [one]]);
  });

  it('keeps the heading role of its component on the box', () => {
    const { box } = draw(<Box component="h2" scroll dataTestId="s" />);
    expect(box).toHaveAttribute('role', 'heading');
    expect(box).toHaveAttribute('aria-level', '2');
  });

  it('scrollMarginTop is the web scroll margin, so native draws nothing for it', () => {
    render(<Box scrollMarginTop={2} mb={2} dataTestId="reveal" />);
    const reveal = screen.getByTestId('reveal');
    expect(reveal).not.toHaveAttribute('scrollmargintop');
    expect(reveal.style.scrollMarginTop).toBe('');
    expect(reveal).toHaveStyle({ marginBottom: '16px' });
  });
});
