import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Dialog, DialogActions, DialogContent } from '../index';

const paper = () => screen.getByRole('dialog');

/** Every rule emotion injected, one string each (it writes through the CSSOM in speedy mode). */
function injectedRules(): string[] {
  return Array.from(document.querySelectorAll('style')).flatMap((tag) =>
    Array.from(tag.sheet?.cssRules ?? [], (rule) => rule.cssText),
  );
}

/**
 * The declarations the paper takes below `sm`. jsdom applies no media query, so
 * the rule's own text is what there is to read; `where` is the zero-specificity
 * rule, `bodyScroll` the two-class rule of `scroll="body"`, and `plain` the one
 * that beats the caller's plain `sx`.
 */
function phoneRules(): { plain: string; where: string; bodyScroll: string } {
  const own = Array.from(paper().classList).find((name) => name.startsWith('css-'));
  const phone = injectedRules()
    .filter((rule) => rule.startsWith('@media') && rule.includes('599.95px') && rule.includes(`.${own}`))
    .join('')
    .replace(/\s+/g, '');
  const body = (selector: string) =>
    Array.from(phone.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      .filter(([, at]) => at === selector)
      .map(([, , declarations]) => declarations)
      .join('');
  return {
    plain: body(`.${own}`),
    where: body(`*:where(.${own})`),
    bodyScroll: body(`.${own}.MuiDialog-paperScrollBody`).replace(/:0px;/g, ':0;'),
  };
}

describe('Dialog bottom-sheet (web)', () => {
  it.each(['xs', 'sm', 'md', 'lg', 'xl'] as const)('is flush and full width below sm at size %s', (size) => {
    render(<Dialog open variant="bottom-sheet" size={size}><DialogContent>Body</DialogContent></Dialog>);
    const { plain, where } = phoneRules();
    for (const declaration of [
      'width:100%',
      'max-width:100%',
      'margin-left:0',
      'margin-right:0',
      'margin-bottom:0',
      'border-bottom-left-radius:0',
      'border-bottom-right-radius:0',
    ]) {
      // jsdom writes a zero margin back as `0px`.
      expect(plain.replace(/:0px;/g, ':0;')).toContain(`${declaration};`);
    }
    expect(where).toContain('padding-bottom:env(safe-area-inset-bottom,0px);');
  });

  it('names no maxHeight, top corner or padding below sm, so the caller\'s sx keeps them', () => {
    render(
      <Dialog open variant="bottom-sheet" PaperProps={{ sx: { maxHeight: '95vh', borderTopLeftRadius: '4px', paddingBottom: '8px' } }}>
        <DialogContent>Body</DialogContent>
      </Dialog>,
    );
    const { plain } = phoneRules();
    expect(plain).toContain('width:100%;');
    expect(plain).not.toMatch(/max-height|border-top|border-radius|padding/);
    const style = getComputedStyle(paper());
    expect(style.maxHeight).toBe('95vh');
    expect(style.borderTopLeftRadius).toBe('4px');
    expect(style.paddingBottom).toBe('8px');
  });

  it('stands the scroll="body" paper on the foot below sm, past MUI\'s two-class width rule', () => {
    render(<Dialog open variant="bottom-sheet" scroll="body"><DialogContent>Body</DialogContent></Dialog>);
    expect(paper()).toHaveClass('MuiDialog-paperScrollBody');
    const { plain, bodyScroll } = phoneRules();
    expect(plain).toContain('border-bottom-left-radius:0');
    for (const declaration of ['width:100%', 'max-width:100%', 'margin-left:0', 'margin-right:0', 'margin-bottom:0', 'margin-top:16px', 'vertical-align:bottom', 'box-sizing:border-box']) {
      expect(bodyScroll).toContain(`${declaration};`);
    }
  });

  it('names the top margin below sm, so a caller\'s margin shorthand cannot lift the sheet', () => {
    render(
      <Dialog open variant="bottom-sheet" PaperProps={{ sx: { m: 1 } }}>
        <DialogContent>Body</DialogContent>
      </Dialog>,
    );
    expect(phoneRules().plain).toContain('margin-top:auto;');
  });

  it('writes no phone rule for the other variants', () => {
    for (const variant of ['default', 'glass', 'fullscreen'] as const) {
      const { unmount } = render(<Dialog open variant={variant}><DialogContent>Body</DialogContent></Dialog>);
      expect(phoneRules()).toEqual({ plain: '', where: '', bodyScroll: '' });
      unmount();
    }
  });

  it('anchors a content-height paper at the bottom, with size, corners and inset from sm up', () => {
    render(<Dialog open variant="bottom-sheet" size="xs" borderRadius="xl"><DialogContent>Body</DialogContent></Dialog>);
    const style = getComputedStyle(paper());
    expect(style.marginTop).toBe('auto');
    expect(style.marginBottom).toBe('16px');
    expect(style.marginLeft).toBe('16px');
    expect(style.borderRadius).toBe('24px');
    expect(style.maxWidth).toBe('25rem');
    expect(style.height).not.toBe('100%');
    expect(paper()).toHaveAttribute('aria-modal', 'true');
  });

  it('retains the centered layout for the default variant', () => {
    render(<Dialog open><DialogContent>Body</DialogContent></Dialog>);
    expect(getComputedStyle(paper()).marginTop).toBe('16px');
  });

  it('focuses inside the sheet, dismisses on Escape and merges caller paper props', async () => {
    const onClose = vi.fn();
    render(
      <Dialog open variant="bottom-sheet" title="Confirm" onClose={onClose} showCloseButton={false}
        PaperProps={{ className: 'caller-paper' }}>
        <DialogContent>Body</DialogContent>
        <DialogActions><button>Continue</button></DialogActions>
      </Dialog>,
    );
    expect(paper()).toHaveClass('caller-paper');
    await waitFor(() => expect(paper()).toContainElement(document.activeElement as HTMLElement));
    fireEvent.keyDown(paper(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledExactlyOnceWith();
    expect(screen.queryAllByTestId('dialog-close')).toHaveLength(0);
  });

  it('preserves backdrop dismissal and persistence', () => {
    const onClose = vi.fn();
    const sheet = (persistent: boolean) => (
      <Dialog open variant="bottom-sheet" onClose={onClose} persistent={persistent}><DialogContent>Body</DialogContent></Dialog>
    );
    const { rerender } = render(sheet(false));
    const container = () => document.querySelector('.MuiDialog-container') as HTMLElement;
    fireEvent.mouseDown(container());
    fireEvent.click(container());
    expect(onClose).toHaveBeenCalledExactlyOnceWith();
    rerender(sheet(true));
    fireEvent.mouseDown(container());
    fireEvent.click(container());
    fireEvent.keyDown(paper(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
