/**
 * `columns` (FUT-6802): the options in equal tracks, row by row, for the
 * `default` and `cards` looks; a group with a long label takes one track while
 * the group itself is narrow. jsdom has no container queries, so the narrow
 * fall is asserted as the rule emotion wrote, and its arithmetic through
 * `columnsAt`, which the native renderer draws from.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { RadioGroup } from '../RadioGroup';
import { columnsAt, RADIO_ONE_COLUMN_BELOW } from '../RadioGroup.metrics';

afterEach(cleanup);

const PRACAS = [
  { value: 'grelha', label: 'Grelha' },
  { value: 'fritura', label: 'Fritura' },
  { value: 'saladas', label: 'Saladas' },
  { value: 'bebidas', label: 'Bebidas' },
];
const WITH_EXPEDICAO = [...PRACAS, { value: 'expo', label: 'Expedição “Expedição Delivery”' }];

/** Every rule emotion wrote, as one string. */
const css = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');

/** The rules written for one element's classes, at-rules around them included. */
const rulesOf = (element: HTMLElement): string =>
  Array.from(element.classList)
    .flatMap((name) => css().match(new RegExp(`(@container[^{]*\\{)?\\.${name}[^{]*\\{[^}]*\\}`, 'gu')) ?? [])
    .join('\n');

describe('RadioGroup columns', () => {
  it('lays the default radios in the asked number of equal tracks', () => {
    render(<RadioGroup aria-label="A TV mostra" columns={3} options={PRACAS} value="grelha" dataTestId="tv" />);
    expect(screen.getByTestId('tv-group')).toHaveStyle({ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' });
    // Short labels never fall, so the group is no container: a shrink-to-fit parent keeps its content width.
    expect(rulesOf(screen.getByTestId('tv'))).not.toContain('container-type');
  });

  it('lays the cards in tracks too', () => {
    render(<RadioGroup variant="cards" aria-label="Uso" columns={2} options={PRACAS} value="grelha" dataTestId="uses" />);
    expect(screen.getByTestId('uses-container')).toHaveStyle({ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' });
  });

  it('falls to one track under 480px of the group when a label is long, and only then', () => {
    render(<RadioGroup aria-label="A TV mostra" columns={2} options={WITH_EXPEDICAO} value="grelha" dataTestId="long" />);
    expect(rulesOf(screen.getByTestId('long'))).toContain('container-type:inline-size');
    expect(rulesOf(screen.getByTestId('long'))).toContain('container-name:radio-group');
    const long = rulesOf(screen.getByTestId('long-group'));
    expect(long).toMatch(/@container radio-group \(width < 30rem\)\{\.[\w-]+\{grid-template-columns:minmax\(0, 1fr\);\}/u);
    cleanup();
    render(<RadioGroup aria-label="A TV mostra" columns={2} options={PRACAS} value="grelha" dataTestId="short" />);
    expect(rulesOf(screen.getByTestId('short-group'))).not.toContain('@container');
  });

  it('keeps the direction and no container when columns is unset', () => {
    render(<RadioGroup aria-label="A TV mostra" direction="row" options={PRACAS} value="grelha" dataTestId="row" />);
    expect(screen.getByTestId('row-group')).not.toHaveStyle({ display: 'grid' });
    expect(rulesOf(screen.getByTestId('row'))).not.toContain('container-type');
  });
});

describe('columnsAt', () => {
  it('keeps the asked count for short labels at any width', () => {
    expect(columnsAt(3, PRACAS, null)).toBe(3);
    expect(columnsAt(2, PRACAS, 200)).toBe(2);
  });

  it('draws a long label in one column until the group is 480px wide', () => {
    expect(columnsAt(2, WITH_EXPEDICAO, null)).toBe(1);
    expect(columnsAt(2, WITH_EXPEDICAO, RADIO_ONE_COLUMN_BELOW - 1)).toBe(1);
    expect(columnsAt(3, WITH_EXPEDICAO, RADIO_ONE_COLUMN_BELOW)).toBe(3);
  });

  it('asks for at least one whole column', () => {
    expect(columnsAt(0, PRACAS, 600)).toBe(1);
    expect(columnsAt(2.7, PRACAS, 600)).toBe(2);
  });
});
