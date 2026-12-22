import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Drawer, DrawerContent, type DrawerProps } from '..';

/**
 * `paperStyle` on the web. `maxHeight` is read on a side drawer: jsdom cascades
 * by sheet order, not specificity, so MUI's own `maxHeight` hides it at the bottom.
 */
function paperOf(props: Partial<DrawerProps>): CSSStyleDeclaration {
  render(
    <Drawer open onClose={vi.fn()} {...props}>
      <DrawerContent>corpo</DrawerContent>
    </Drawer>,
  );
  return getComputedStyle(document.querySelector('.MuiDrawer-paper') as HTMLElement);
}

describe('Drawer paperStyle (web)', () => {
  it('rounds, caps and centres a bottom sheet', () => {
    const paper = paperOf({
      anchor: 'bottom',
      height: 'auto',
      paperStyle: { borderTopLeftRadius: 16, maxWidth: 480 },
    });
    expect(paper.borderTopLeftRadius).toBe('1rem');
    expect(paper.maxWidth).toBe('min(100%, 30rem)');
    expect(paper.marginInline).toBe('auto');
  });

  it('caps a side drawer where it stands', () => {
    const paper = paperOf({ anchor: 'right', paperStyle: { maxWidth: '90vw', maxHeight: '92vh' } });
    expect(paper.maxHeight).toBe('min(100%, 92vh)');
    expect(paper.maxWidth).toBe('min(100%, 90vw)');
    expect(paper.marginInline).toBe('');
  });

  it('lets paperSx win over it', () => {
    const paper = paperOf({
      anchor: 'bottom',
      paperStyle: { maxWidth: 480 },
      paperSx: { maxWidth: '10px' },
    });
    expect(paper.maxWidth).toBe('10px');
  });

  it('changes nothing when it is left out', () => {
    const paper = paperOf({ anchor: 'bottom' });
    expect(paper.maxWidth).toBe('');
    expect(paper.marginInline).toBe('');
  });

  it('keeps the thin glass wash, which the native build cannot blur', () => {
    expect(paperOf({ variant: 'glass' }).backgroundColor).toBe('rgba(255, 255, 255, 0.1)');
  });
});
