/**
 * Responsive mode's rule, shared by the web and native tables (FUT-7904):
 * which columns each window hides, and the virtual-scroll rule both read.
 */
import { describe, expect, it } from 'vitest';

import { hasHideableColumns, priorityHidden, tableWidthClass, widthClassOf } from '../Table.responsive';
import { tableRowHeight, virtualHeight } from '../Table.virtual';

describe('tableWidthClass', () => {
  it.each([
    [390, 'mobile'],
    [899, 'mobile'],
    [900, 'tablet'],
    [1199, 'tablet'],
    [1200, 'wide'],
  ] as const)('%i px is %s', (width, expected) => {
    expect(tableWidthClass(width)).toBe(expected);
  });
});

describe('widthClassOf', () => {
  it('lets a phone win over a tablet, as the web’s two queries did', () => {
    expect(widthClassOf(true, true)).toBe('mobile');
    expect(widthClassOf(false, true)).toBe('tablet');
    expect(widthClassOf(false, false)).toBe('wide');
  });
});

describe('priorityHidden', () => {
  const priorities = [1, 4, 2, 5, 3, 6];

  it('hides half on a phone, lowest priority (highest number) first', () => {
    expect(priorityHidden(priorities, 6, 'mobile')).toEqual([5, 3, 1]);
  });

  it('hides a third on a tablet, rounding down', () => {
    expect(priorityHidden(priorities, 6, 'tablet')).toEqual([5, 3]);
    expect(priorityHidden([1, 2], 2, 'tablet')).toEqual([]);
  });

  it('hides nothing wide, or with no priorities', () => {
    expect(priorityHidden(priorities, 6, 'wide')).toEqual([]);
    expect(priorityHidden(undefined, 6, 'mobile')).toEqual([]);
  });
});

describe('hasHideableColumns', () => {
  it('is whether the class hides any column at all, whatever the caller has shown since (FUT-8634)', () => {
    expect(hasHideableColumns([1, 2, 3, 4], 4, 'mobile')).toBe(true);
    expect(hasHideableColumns([1, 2], 2, 'tablet')).toBe(false);
    expect(hasHideableColumns([1, 2, 3, 4], 4, 'wide')).toBe(false);
    expect(hasHideableColumns(undefined, 4, 'mobile')).toBe(false);
  });
});

describe('virtualHeight and tableRowHeight', () => {
  it('virtualizes only a numeric containerHeight with a positive rowHeight', () => {
    expect(virtualHeight({ virtualScrolling: true, containerHeight: 300 })).toBe(300);
    expect(virtualHeight({ virtualScrolling: true, containerHeight: '300px' })).toBeUndefined();
    expect(virtualHeight({ virtualScrolling: true, containerHeight: 0 })).toBeUndefined();
    expect(virtualHeight({ virtualScrolling: true, containerHeight: 300, rowHeight: 0 })).toBeUndefined();
    expect(virtualHeight({ containerHeight: 300 })).toBeUndefined();
  });

  it('draws a row 52 tall unless told otherwise', () => {
    expect(tableRowHeight(undefined)).toBe(52);
    expect(tableRowHeight(40)).toBe(40);
  });
});
