import { cleanup, render, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { getLuminance } from '../../../tokens/color';
import { controlNeutral } from '../../../tokens/ink';
import { useFormHold } from '../FormHold';
import { FormContainer } from '../total-form';
import { Button } from './Button';
import { softGround } from './Button.ground.value';
import type { ButtonProps } from './Button.types';

/**
 * FUT-4861: the press ripple is painted in the absolute OPPOSITE the label's
 * ink (so it never moves the surface toward the label), and the focus pulsate
 * keeps `currentColor`. Read off the rules the button's emotion class emitted;
 * the browser pass holds the pixels.
 */
const VARIANTS = ['solid', 'outline', 'text', 'ghost', 'glass', 'gradient'] as const;
const COLORS = ['primary', 'success', 'danger', 'neutral'] as const;
const PRESS = '.MuiTouchRipple-ripple:not(.MuiTouchRipple-ripplePulsate)';

/** A rule, or the rules of an `@supports` the browsers of today all answer. */
const supported = (rule: CSSRule): CSSRule[] => (rule.cssText.startsWith('@supports') ? Array.from((rule as CSSGroupingRule).cssRules) : [rule]);

const rules = (inside: (rule: CSSRule) => CSSRule[] = supported): CSSStyleRule[] =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).flatMap(inside))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);

const colorOf = (selector: (s: string) => boolean): string | undefined =>
  rules()
    .filter((r) => selector(r.selectorText))
    .map((r) => r.style.getPropertyValue('color'))
    .filter(Boolean)
    .pop();

const renderButton = (mode: 'light' | 'dark', props: ButtonProps): { cls: string } => {
  render(
    <ThemeProvider theme={createTheme({ palette: { mode } })}>
      <Button {...props} dataTestId="b">
        Salvar
      </Button>
    </ThemeProvider>,
  );
  const cls = screen.getByTestId('b').className.split(/\s+/u).find((c) => c.startsWith('css-'));
  if (!cls) throw new Error('no emotion class');
  return { cls };
};

const BLACK = ['#000', '#000000', 'rgb(0, 0, 0)'];
const WHITE = ['#fff', '#ffffff', 'rgb(255, 255, 255)'];

/** The fill a variant paints its label on, read from the theme and not from the component. */
const FILLED = new Set<string>(['solid', 'gradient']);

const surfaceOf = (theme: ReturnType<typeof createTheme>, variant: string, color: string): string => {
  const fill: Record<string, string> = {
    primary: theme.palette.primary.main,
    success: theme.palette.success.main,
    danger: theme.palette.error.main,
    neutral: controlNeutral(theme).main,
  };
  return String(fill[color]);
};

/** Every rule of the held state, `suffix` after the button's own selector. */
const heldRule = (cls: string, suffix = ''): CSSStyleDeclaration | undefined =>
  rules().find((r) => r.selectorText === `.${cls}:has(${PRESS})${suffix}`)?.style;

describe('Button press ripple colour (FUT-4861)', () => {
  describe.each(['light', 'dark'] as const)('in %s mode', (mode) => {
    it.each(VARIANTS.flatMap((variant) => COLORS.map((color) => ({ variant, color }))))(
      '$variant $color: a filled button\'s press ripple sits on the fill side of the label, any other is not tinted',
      ({ variant, color }) => {
        const { cls } = renderButton(mode, { variant, color });
        const press = colorOf((s) => s === `.${cls} ${PRESS}`);
        if (!FILLED.has(variant)) {
          expect(press).toBeUndefined();
          return;
        }
        const label = String(colorOf((s) => s === `.${cls}`));
        const surface = surfaceOf(createTheme({ palette: { mode } }), variant, color);
        expect(getLuminance(surface) >= getLuminance(label) ? WHITE : BLACK).toContain(String(press));
      },
    );
  });

  it('paints black under a white label and white under a dark one', () => {
    const solid = renderButton('light', { variant: 'solid', color: 'primary' });
    expect(BLACK).toContain(String(colorOf((s) => s === `.${solid.cls} ${PRESS}`)));
  });

  it('leaves a pulse button\'s press ripple in MUI\'s colour, since it keeps MUI\'s layer over the label', () => {
    const { cls } = renderButton('light', { variant: 'solid', color: 'primary', pulse: true });
    expect(colorOf((s) => s === `.${cls} ${PRESS}`)).toBeUndefined();
  });

  it.each(['outline', 'text', 'ghost', 'glass'] as const)('a held %s button wears its rest look, with a ring in place of the ripple (FUT-8231)', (variant) => {
    for (const pulse of [false, true]) {
      const { cls } = renderButton('light', { variant, color: 'primary', pulse });
      const held = heldRule(cls);
      expect(['color', 'background-color'].map((name) => held?.getPropertyValue(name) ?? ''), 'what outweighs the caller').toEqual(['', '']);
      const kept = variant === 'text' ? ':not(.active)' : '';
      const underMouse = rules().find((r) => r.selectorText === `.${cls}:where(:has(${PRESS})${kept}):hover`)?.style;
      expect(underMouse?.color).toBe(colorOf((s) => s === `.${cls}`));
      expect(underMouse?.getPropertyValue('background-color')).toBeTruthy();
      expect(heldRule(cls, ' .MuiTouchRipple-root')?.getPropertyValue('box-shadow')).toMatch(/^inset 0 0 0 \S+ currentcolor$/iu);
      expect(heldRule(cls, ' .MuiTouchRipple-ripple')?.color).toBe('transparent');
      const bare = rules((rule) => [rule]).filter((r) => r.selectorText.includes(':has('));
      expect(bare, 'a `:has()` outside `@supports` slows every test of a host').toEqual([]);
      cleanup();
    }
  });

  it.each([{ inline: true }, { paddingX: 0 }, { paddingX: 'px(2)' }] as const)('%o: with no room beside the word a press is a line under it, not a ring through its letters (FUT-8231)', (shape) => {
    const { cls } = renderButton('light', { variant: 'text', ...shape });
    expect(heldRule(cls, ' .MuiTouchRipple-root')?.getPropertyValue('box-shadow')).toMatch(/^inset 0 -\S+ 0 0 currentcolor$/iu);
    cleanup();
  });

  it('a filled button and one told its ground draw no ring', () => {
    const cases: ButtonProps[] = [
      { variant: 'solid' },
      { variant: 'gradient' },
      { variant: 'outline', ground: softGround('soft-success') },
    ];
    for (const props of cases) {
      const { cls } = renderButton('light', props);
      expect(heldRule(cls, ' .MuiTouchRipple-root')).toBeUndefined();
      cleanup();
    }
  });

  it('a button its form holds draws no ring: it keeps its own look, whatever is pressed', () => {
    const Uploading = (): null => {
      useFormHold('photo', true);
      return null;
    };
    render(
      <FormContainer initialValues={{}} onSubmit={vi.fn()}>
        <Uploading />
        <Button type="submit" variant="outline" dataTestId="b">Salvar</Button>
      </FormContainer>,
    );
    const button = screen.getByTestId('b');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    const cls = button.className.split(/\s+/u).find((c) => c.startsWith('css-'));
    expect(heldRule(String(cls), ' .MuiTouchRipple-root')).toBeUndefined();
    cleanup();
  });

  it('does not repaint the focus pulsate or the ripple child', () => {
    const { cls } = renderButton('light', { variant: 'solid', color: 'primary' });
    const own = rules().filter((r) => r.selectorText.startsWith(`.${cls} `) && r.selectorText.includes('MuiTouchRipple'));
    const repainted = own.filter((r) => r.style.getPropertyValue('color'));
    expect(repainted.map((r) => r.selectorText)).toEqual([`.${cls} ${PRESS}`]);
    expect(own.some((r) => /ripplePulsate(?!\))/u.test(r.selectorText.replace(PRESS, '')))).toBe(false);
  });
});
