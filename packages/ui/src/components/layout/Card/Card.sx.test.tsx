import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card';

/** Every `:hover` rule emotion wrote for the element's own classes. */
function hoverRules(element: HTMLElement): string[] {
  const css = Array.from(document.querySelectorAll('style'), (s) => s.textContent ?? '').join('\n');
  return Array.from(element.classList).flatMap((name) =>
    Array.from(css.matchAll(new RegExp(`\\.${name}:hover\\{([^}]*)\\}`, 'g')), (m) => m[1] ?? ''),
  );
}

const OWN_HOVER = { borderColor: 'rgb(255, 0, 0)', '&:hover': { backgroundColor: 'rgb(0, 0, 255)' } };

/**
 * A caller's `sx` key replaces the library's key of the same name, as one
 * object spread: its `&:hover` is the whole hover, so the library's hover
 * border never comes back over a caller's resting border (FUT-7008 R1 B1,
 * future-pay's selectable card).
 */
describe('Card sx (web)', () => {
  it("lets a caller's &:hover replace the variant's hover whole", () => {
    render(
      <Card variant="outlined" dataTestId="own" sx={OWN_HOVER}>
        Mesa 4
      </Card>,
    );
    const rules = hoverRules(screen.getByTestId('own'));
    expect(rules.join(';')).toContain('background-color:rgb(0, 0, 255)');
    expect(rules.join(';')).not.toContain('border-color');
  });

  it("keeps that replacement on an accent card, whose look sits under the caller's", () => {
    render(
      <Card variant="outlined" accent="info" dataTestId="accent-own" sx={OWN_HOVER}>
        Caixa
      </Card>,
    );
    const card = screen.getByTestId('accent-own');
    expect(hoverRules(card).join(';')).not.toContain('border-color');
    expect(getComputedStyle(card).borderLeftWidth).toBe('0.25rem');
  });

  it('applies a function sx after the library look', () => {
    render(
      <Card dataTestId="fn" sx={() => ({ marginTop: '3px' })}>
        Pedido
      </Card>,
    );
    expect(getComputedStyle(screen.getByTestId('fn')).marginTop).toBe('3px');
  });
  it.each(['outlined', 'glass'] as const)("holds an accent card's edge on hover, with no caller sx (%s)", (variant) => {
    render(
      <Card variant={variant} accent="warning" dataTestId={`accent-${variant}`}>
        Falta ativar o caixa
      </Card>,
    );
    // No variant hover is left to repaint or resize the edge, lift the card or bring a shadow or ground back.
    expect(hoverRules(screen.getByTestId(`accent-${variant}`)).join(';')).not.toMatch(/border|transform|box-shadow|background/);
  });
});
