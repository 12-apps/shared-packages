import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RowButton } from './RowButton';

/** The text of every rule written for the element's own classes. */
const rulesOf = (element: Element): string =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((text) => [...element.classList].some((name) => text.includes(`.${name}`)))
    .join('\n');

describe('RowButton cover, hover and description (web)', () => {
  it('stretches the press over the box around it only with cover', () => {
    render(
      <>
        <RowButton aria-label="Card" cover onClick={() => {}} dataTestId="card" />
        <RowButton aria-label="Row" onClick={() => {}} dataTestId="row" />
      </>,
    );
    const card = rulesOf(screen.getByTestId('card'));
    expect(card).toMatch(/::after\s*\{[^}]*content:/u);
    expect(card).toMatch(/::after\s*\{[^}]*position: absolute/u);
    expect(card).toMatch(/::after\s*\{[^}]*inset: 0/u);
    expect(rulesOf(screen.getByTestId('row'))).not.toContain('::after');
  });

  it('names the words that describe it', () => {
    const onClick = vi.fn();
    render(
      <RowButton aria-label="Open parcel" aria-describedby="note" onClick={onClick} dataTestId="row">
        <span id="note">Leaves today</span>
      </RowButton>,
    );
    const row = screen.getByRole('button', { name: 'Open parcel' });
    expect(row).toHaveAccessibleDescription('Leaves today');
    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('stays on the line of the words around it only with inline', () => {
    render(
      <>
        <RowButton aria-label="In a line" inline direction="row" onClick={() => {}} dataTestId="line" />
        <RowButton aria-label="Row" direction="row" onClick={() => {}} dataTestId="row" />
      </>,
    );
    expect(screen.getByTestId('line')).toHaveStyle({ display: 'inline-flex', flexDirection: 'row' });
    expect(screen.getByTestId('row')).toHaveStyle({ display: 'flex' });
  });

  it('turns the ink, not the ground, under the pointer with hover="ink"', () => {
    render(
      <>
        <RowButton aria-label="Ink" hover="ink" onClick={() => {}} dataTestId="ink" />
        <RowButton aria-label="Wash" onClick={() => {}} dataTestId="wash" />
      </>,
    );
    const hoverOf = (id: string) => rulesOf(screen.getByTestId(id)).split('\n').filter((line) => line.includes(':hover')).join('\n');
    expect(hoverOf('ink')).toMatch(/[^-]color:/u);
    expect(hoverOf('ink')).not.toContain('background-color');
    // As the wash: never where a tap leaves the hover behind, never while disabled.
    expect(hoverOf('ink')).toContain(':hover:not(:disabled)');
    expect(rulesOf(screen.getByTestId('ink'))).toMatch(/@media \(hover: ?hover\)/u);
    expect(rulesOf(screen.getByTestId('wash'))).toContain('background-color: rgba(0, 0, 0, 0.04)');
  });
});
