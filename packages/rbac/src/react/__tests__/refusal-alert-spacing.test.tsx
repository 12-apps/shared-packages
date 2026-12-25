// @vitest-environment jsdom
/**
 * RefusalAlert's spacing (FUT-8315, sp#1614 R1 UI-1): 16px under the alert, a
 * 16px gap kept above it when it scrolls itself into view, and 8px between
 * the server's sentence and the host's way out. The props moved from `sx` to
 * the layout Box's neutral ones, and no other test reads them.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RefusalAlert } from '../refusal-alert';

/**
 * A property as the emotion rules for `el`'s classes declare it. jsdom's CSSOM
 * and computed style drop properties they do not know, `scroll-margin-top`
 * among them, so the rule text in the style tags is read instead.
 */
function declared(el: Element, property: string): string {
  const css = [...document.querySelectorAll('style')].map((tag) => tag.textContent ?? '').join('');
  const values = [...el.classList].flatMap((name) =>
    [...css.matchAll(new RegExp(`\\.${name}\\{([^}]*)\\}`, 'g'))].flatMap(([, body]) =>
      (body ?? '')
        .split(';')
        .map((declaration) => declaration.split(':'))
        .filter(([key]) => key?.trim() === property)
        .map(([, value]) => value?.trim() ?? ''),
    ),
  );
  return values.at(-1) ?? '';
}

describe('RefusalAlert spacing', () => {
  it('keeps 16px under it and above it on scroll, and 8px over the way out', () => {
    const { container } = render(
      <RefusalAlert
        title="Não foi possível salvar"
        refusal={{ error: 'Sem vagas.', status: 402 }}
        action={() => <button data-testid="way-out">Ver planos</button>}
        testId="refusal"
      />,
    );
    const outer = container.firstElementChild as HTMLElement;
    expect(outer.contains(screen.getByTestId('refusal'))).toBe(true);
    expect(getComputedStyle(outer).marginBottom).toBe('16px');
    expect(declared(outer, 'scroll-margin-top')).toBe('16px');
    const wayBox = screen.getByTestId('way-out').parentElement as HTMLElement;
    expect(getComputedStyle(wayBox).marginTop).toBe('8px');
  });
});
