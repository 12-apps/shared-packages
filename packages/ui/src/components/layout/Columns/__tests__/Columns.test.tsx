import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Columns } from '../Columns';
import { columnRows, columnShares, columnsTemplate, isColumnsWide } from '../Columns.metrics';

/** The CSS emotion wrote into the document, where the container query lives. */
const emittedCss = (): string =>
  Array.from(document.querySelectorAll('style'))
    .map((node) => node.textContent ?? '')
    .join('\n');

describe('Columns metrics', () => {
  it('turns at the threshold itself: below is one column, from it up the columns', () => {
    expect(isColumnsWide(759, 760)).toBe(false);
    expect(isColumnsWide(760, 760)).toBe(true);
    expect(isColumnsWide(390, 760)).toBe(false);
    expect(isColumnsWide(1280, 760)).toBe(true);
  });

  it('writes the fractions as minmax(0, …fr) tracks, a bad share as 1', () => {
    expect(columnsTemplate([3, 2])).toBe('minmax(0, 3fr) minmax(0, 2fr)');
    expect(columnsTemplate([1, 1])).toBe('minmax(0, 1fr) minmax(0, 1fr)');
    expect(columnShares([0, -1, Number.NaN, 2])).toEqual([1, 1, 1, 2]);
    expect(columnShares([])).toEqual([1]);
  });

  it('flows extra children into new rows, as a grid does', () => {
    expect(columnRows(['a', 'b', 'c'], 2)).toEqual([['a', 'b'], ['c']]);
    expect(columnRows([], 2)).toEqual([]);
  });
});

/**
 * jsdom lays nothing out and does not evaluate a container query, so the web
 * half is asserted on what it declares: one column by default, the given
 * fractions inside `@container <name> (min-width: <from>)`. The browser proof,
 * below and above the threshold, is the `Columns/Tests` stories.
 */
describe('Columns (web)', () => {
  it('is one column until its own container reaches `from`, then the fractions', () => {
    render(
      <Columns columns={[3, 2]} from={760} gap={2} align="start" dataTestId="cols">
        <div>a</div>
        <div>b</div>
      </Columns>,
    );
    const outer = screen.getByTestId('cols');
    expect(outer).toHaveStyle({ containerType: 'inline-size' });
    const grid = outer.firstElementChild as HTMLElement;
    expect(grid).toHaveStyle({ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '16px', alignItems: 'start' });
    const css = emittedCss();
    expect(css).toMatch(/@container columns-[\w-]+ \(min-width: 47\.5rem\)/);
    expect(css).toContain('grid-template-columns:minmax(0, 3fr) minmax(0, 2fr)');
  });

  it('names each container apart, so a nested Columns answers to its own width', () => {
    const containerNames = () => new Set(emittedCss().match(/container-name:columns-[\w-]+/g) ?? []);
    const before = containerNames();
    render(
      <Columns columns={[1, 1]} from={600} dataTestId="outer">
        <Columns columns={[1, 1]} from={300} dataTestId="inner">
          <div>x</div>
        </Columns>
      </Columns>,
    );
    const added = [...containerNames()].filter((name) => !before.has(name));
    expect(added).toHaveLength(2);
  });

  it('takes the width it is offered, so a shrink-to-fit parent cannot collapse it to 0', () => {
    render(
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <Columns columns={[1, 1]} from={500} dataTestId="centred">
          <div>a</div>
          <div>b</div>
        </Columns>
      </div>,
    );
    expect(screen.getByTestId('centred')).toHaveStyle({ width: '100%', containerType: 'inline-size' });
  });
});
