import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { MARGIN_PX, THICKNESS_PX } from './Separator.metrics';
import { Separator } from './Separator.native';
import type { SeparatorSize } from './Separator.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text.native';
import { Box } from '../Box/Box.native';
import type { InlineLevel } from '../../../platform/inline-level';

const SIZES: SeparatorSize[] = ['xs', 'sm', 'md', 'lg', 'xl'];

/** `#rrggbb` or `rgba()` as the DOM reports it, so a theme colour can be compared. */
function asDom(color: string): string {
  const probe = document.createElement('div');
  probe.style.color = color;
  return probe.style.color;
}

type LaidOut = Element & { __reactLayoutHandler?: (event: { nativeEvent: { layout: { height: number } } }) => void };

const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
const rule = (): HTMLElement => screen.getByTestId('rule');
/** The two rules of a labelled separator: the label sits between them. */
const rules = (): [Element, Element] => [rule().firstElementChild as Element, rule().lastElementChild as Element];

describe('Separator (native)', () => {
  it('is a horizontal separator, full width, in the divider colour', () => {
    render(<Separator data-testid="rule" />);

    expect(rule().getAttribute('role')).toBe('separator');
    expect(rule().getAttribute('aria-orientation')).toBe('horizontal');
    expect(styleOf(rule()).width).toBe('100%');
    expect(styleOf(rule()).height).toBe(`${THICKNESS_PX.md}px`);
    expect(styleOf(rule()).backgroundColor).toBe(asDom(createUiTheme().palette.divider));
  });

  it('runs down when vertical', () => {
    render(<Separator orientation="vertical" data-testid="rule" />);

    expect(rule().getAttribute('aria-orientation')).toBe('vertical');
    expect(styleOf(rule()).width).toBe(`${THICKNESS_PX.md}px`);
    expect(styleOf(rule()).height).toBe('100%');
  });

  it.each(SIZES)('takes its thickness and margin from size %s', (size) => {
    render(<Separator size={size} data-testid="rule" />);

    expect(styleOf(rule()).height).toBe(`${THICKNESS_PX[size]}px`);
    expect(styleOf(rule()).marginTop).toBe(`${MARGIN_PX[size]}px`);
    expect(styleOf(rule()).marginBottom).toBe(`${MARGIN_PX[size]}px`);
    expect(styleOf(rule()).marginLeft).toBe('0px');
  });

  it('puts a margin on the crossing axis only, zero included', () => {
    const { rerender } = render(<Separator size="xs" margin={12} data-testid="rule" />);
    expect(styleOf(rule()).marginTop).toBe('12px');

    rerender(<Separator size="xs" margin={0} data-testid="rule" />);
    expect(styleOf(rule()).marginTop).toBe('0px');

    rerender(<Separator orientation="vertical" margin="0.5rem" data-testid="rule" />);
    expect(styleOf(rule()).marginLeft).toBe('8px');
    expect(styleOf(rule()).marginTop).toBe('0px');
  });

  it('gives a margin React Native cannot read the size’s own', () => {
    render(<Separator size="sm" margin="calc(1px + 1px)" data-testid="rule" />);

    expect(styleOf(rule()).marginTop).toBe(`${MARGIN_PX.sm}px`);
  });

  it.each([
    [0.5, '50%'],
    [120, '120px'],
    ['25%', '25%'],
    ['2rem', '32px'],
    [0, '100%'],
    ['calc(50% - 8px)', '100%'],
  ])('reads length %s as %s', (length, width) => {
    render(<Separator length={length} data-testid="rule" />);

    expect(styleOf(rule()).width).toBe(width);
  });

  it('takes a colour as written or as a palette path', () => {
    const { rerender } = render(<Separator color="#c2410c" data-testid="rule" />);
    expect(styleOf(rule()).backgroundColor).toBe(asDom('#c2410c'));

    rerender(<Separator color="primary.main" data-testid="rule" />);
    expect(styleOf(rule()).backgroundColor).toBe(asDom(createUiTheme().palette.primary.main));
  });

  const light = createUiTheme().palette;

  it.each([
    ['error.main', light.danger.main],
    ['error.dark', light.danger.dark],
    ['common.black', '#000'],
    ['common.white', '#fff'],
    ['nope.main', light.divider],
    ['grey.A100', light.divider],
    ['rgba(0,0,0,0.5)', 'rgba(0,0,0,0.5)'],
  ])('paints %s solid and dashed', (color, painted) => {
    const { rerender } = render(<Separator color={color} data-testid="rule" />);
    expect(styleOf(rule()).backgroundColor).toBe(asDom(painted));

    rerender(<Separator variant="dashed" color={color} data-testid="rule" />);
    expect(rule().querySelector('line')?.getAttribute('stroke')).toBe(painted);
  });

  const dark = createUiTheme({ mode: 'dark' });

  it.each([
    ['error.main', dark.palette.danger.main],
    ['common.black', '#000'],
    ['common.white', '#fff'],
  ])('paints %s in the dark theme', (color, painted) => {
    render(
      <UiProvider theme={dark}>
        <Separator color={color} data-testid="rule" />
      </UiProvider>,
    );

    expect(styleOf(rule()).backgroundColor).toBe(asDom(painted));
  });

  it.each([
    ['dashed', 6, 'horizontal'],
    ['dotted', 2, 'vertical'],
  ] as const)('draws %s as an SVG stroke', (variant, dash, orientation) => {
    render(<Separator variant={variant} size="sm" orientation={orientation} color="#c2410c" data-testid="rule" />);

    const line = rule().querySelector('line');
    expect(line?.getAttribute('stroke-dasharray')?.split(/[ ,]+/).map(Number)).toEqual([dash, dash]);
    expect(line?.getAttribute('stroke-width')).toBe('2');
    expect(line?.getAttribute(orientation === 'horizontal' ? 'x2' : 'y2')).toBe('100%');
    expect(styleOf(rule()).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('draws a rule on each side of a label, and names the group a separator', () => {
    render(<Separator data-testid="rule">ou pague no caixa</Separator>);

    expect(rule().getAttribute('role')).toBe('separator');
    expect(rule().textContent).toBe('ou pague no caixa');
    for (const side of rules()) {
      expect(styleOf(side).flexGrow).toBe('1');
      expect(styleOf(side).minWidth).toBe('16px');
      expect(styleOf(side).marginTop).toBe('0px');
    }
    expect(styleOf(rule()).marginTop).toBe(`${MARGIN_PX.md}px`);
    expect(styleOf(rule()).flexDirection).toBe('row');
  });

  it('keeps a set length on the rules beside a horizontal label', () => {
    render(
      <Separator data-testid="rule" length={40}>
        ou
      </Separator>,
    );

    for (const side of rules()) expect(styleOf(side).width).toBe('40px');
  });

  it.each([
    [undefined, { alignSelf: 'stretch', flexGrow: '1', height: '', maxHeight: '', minHeight: '16px' }],
    // A relative length is a ceiling on the share, never a percentage height:
    // Yoga counts that against the window and stretches an unsized row to it.
    [0.4, { alignSelf: 'stretch', flexGrow: '1', height: '', maxHeight: '40%', minHeight: '16px' }],
    ['50%', { alignSelf: 'stretch', flexGrow: '1', height: '', maxHeight: '50%', minHeight: '16px' }],
    [48, { alignSelf: '', flexGrow: '', height: '48px', maxHeight: '', minHeight: '0px' }],
  ])('lays out a labelled vertical separator of length %s', (length, expected) => {
    render(
      <Separator orientation="vertical" length={length} data-testid="rule">
        ou
      </Separator>,
    );

    expect(styleOf(rule()).flexDirection).toBe('column');
    expect(styleOf(rule()).alignSelf).toBe(expected.alignSelf);
    for (const side of rules()) {
      expect(styleOf(side).flexGrow).toBe(expected.flexGrow);
      expect(styleOf(side).height).toBe(expected.height);
      expect(styleOf(side).maxHeight).toBe(expected.maxHeight);
      expect(styleOf(side).minHeight).toBe(expected.minHeight);
    }
  });

  // The web's flex items shrink by default; React Native's do not.
  it.each([
    ['horizontal', undefined, 'minHeight'],
    ['horizontal', 200, 'minHeight'],
    ['horizontal', '50%', 'minHeight'],
    ['vertical', undefined, 'minWidth'],
    ['vertical', 200, 'minWidth'],
  ] as const)('gives way in a tight %s run of length %s, never thinner than itself', (orientation, length, floor) => {
    render(<Separator data-testid="rule" orientation={orientation} length={length} />);

    expect(styleOf(rule()).flexShrink).toBe('1');
    expect(styleOf(rule())[floor]).toBe('3px');
  });

  // Yoga cannot tell a column from a row, and a column that shrinks the group squashes its label.
  it.each([undefined, '50%', 200] as const)('never shrinks a labelled group, length %s', (length) => {
    render(
      <Separator data-testid="rule" length={length}>
        ou
      </Separator>,
    );
    const label = rule().children[1] as LaidOut;

    for (const height of [15.7, 54.6]) {
      act(() => label.__reactLayoutHandler?.({ nativeEvent: { layout: { height } } }));

      expect(styleOf(rule()).flexShrink).toBe('0');
      // No floor from a measured label, so a label that changes leaves no height behind.
      expect(styleOf(rule()).minHeight).toBe('0px');
      expect(styleOf(rule()).maxWidth).toBe('100%');
    }
  });

  // With a flex basis Yoga sizes the group without its gaps, and squeezes the label in a row.
  it('sizes the rules beside a horizontal label from their content, in a group that stretches', () => {
    render(<Separator data-testid="rule">ou</Separator>);

    expect(styleOf(rule()).alignSelf).toBe('stretch');
    for (const side of rules()) expect(styleOf(side).flexBasis).toBe('auto');
  });

  it('takes a line of its own beside fields', () => {
    expect((Separator as InlineLevel).inlineLevel).toBe(false);
  });
});

describe('a labelled Separator (native) in a box that says what its words look like', () => {
  const drawn = (label: React.ReactNode, said: boolean): string => {
    cleanup();
    render(
      <UiProvider>
        <Box text={said ? { align: 'end', color: 'danger', ink: 'onTint', noWrap: true } : undefined}>
          <Separator data-testid="rule">{label}</Separator>
        </Box>
      </UiProvider>,
    );
    return rule().outerHTML;
  };

  it('keeps its own label', () => {
    expect(drawn('ou', true)).toBe(drawn('ou', false));
  });

  it('gives the colour around to a Text of the caller', () => {
    const own = <Text testID="own">ou</Text>;
    drawn(own, false);
    const before = styleOf(screen.getByTestId('own')).color;
    drawn(own, true);
    expect(styleOf(screen.getByTestId('own')).color).not.toBe(before);
  });
});
