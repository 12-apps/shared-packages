import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Box } from './Box';
import { Stack } from '../Stack/Stack';
import { AppFrame } from '../AppFrame/AppFrame';

/** `bleed="end"`: a band runs to `AppFrame.Main`'s very edge, under its end room, and pads its content back (FUT-9273). */

/** Every rule the page's style tags hold, without whitespace. */
const allCss = (): string =>
  Array.from(document.querySelectorAll('style'), (tag) => tag.textContent ?? '')
    .join('\n')
    .replace(/\s+/g, '');

/** The rules written for the element's own classes. */
function rulesOf(id: string): string {
  const css = allCss();
  return Array.from(screen.getByTestId(id).classList)
    .map((name) => css.split('}').filter((rule) => rule.includes(`.${name}`)).join('}'))
    .join('}');
}

/** What a bleeding box writes: Main's published end gutter, out and back; 0px where no Main publishes one. */
const END = 'margin-right:calc(-1*var(--app-frame-end-gutter,0px));padding-right:var(--app-frame-end-gutter,0px);';

describe('Box bleed="end" (web)', () => {
  it("runs out by the larger of the default Main's gutter and its end room, 16px on a phone and 24px from md", () => {
    render(
      <AppFrame.Main endRoom="var(--tab-room, 0px)" dataTestId="main">
        <Box bleed="end" dataTestId="band" />
      </AppFrame.Main>,
    );
    expect(rulesOf('band')).toContain(END);
    const main = rulesOf('main');
    expect(main).toMatch(/@media\(min-width:0px\)\{\.[\w-]+\{--app-frame-end-gutter:max\(16px,var\(--tab-room,0px\)\);[^}]*padding-inline-end:max\(16px,var\(--tab-room,0px\)\);/);
    expect(main).toMatch(/@media\(min-width:900px\)\{\.[\w-]+\{--app-frame-end-gutter:max\(24px,var\(--tab-room,0px\)\);/);
  });

  it('follows the gutter of the Main it sits in', () => {
    render(
      <>
        <AppFrame.Main p={1} endRoom="var(--tab-room, 0px)" dataTestId="tight">
          <Box bleed="end" dataTestId="band" />
        </AppFrame.Main>
        <AppFrame.Main p={{ xs: 1, lg: 4 }} dataTestId="roomless" />
      </>,
    );
    expect(rulesOf('band')).toContain(END);
    const tight = rulesOf('tight');
    expect(tight).toContain('--app-frame-end-gutter:max(8px,var(--tab-room,0px))');
    expect(tight).not.toMatch(/--app-frame-end-gutter:max\((16|24)px/);
    // With no room, the end gutter is Main's own padding, per breakpoint it sets.
    const roomless = rulesOf('roomless');
    expect(roomless).toMatch(/@media\(min-width:0px\)\{\.[\w-]+\{--app-frame-end-gutter:8px;/);
    expect(roomless).toMatch(/@media\(min-width:1200px\)\{\.[\w-]+\{--app-frame-end-gutter:32px;/);
  });

  it('bleeds nothing outside a Main: no length of its own, only the gutter no Main publishes there', () => {
    render(<Box bleed="end" dataTestId="loose" />);
    const rules = rulesOf('loose');
    expect(rules).toContain(END);
    expect(rules.replaceAll('0px', '')).not.toMatch(/\d+(px|rem)/);
  });

  it('wins over mr and pr, and Stack takes it too', () => {
    render(
      <>
        <Box bleed="end" mr={1} pr={1} dataTestId="both" />
        <Stack bleed="end" dataTestId="stack" />
      </>,
    );
    const both = rulesOf('both');
    expect(both.lastIndexOf(END)).toBeGreaterThan(both.indexOf('margin-right:8px'));
    expect(rulesOf('stack')).toContain(END);
  });

  it('writes nothing on a box that does not ask', () => {
    render(<Box mr={1} dataTestId="plain" />);
    expect(rulesOf('plain')).not.toContain('--app-frame-end-gutter');
  });
  it('keeps bleed for itself: no bleed attribute on the element and no unknown-prop warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      render(<Box bleed="end" dataTestId="kept" />);
      expect(screen.getByTestId('kept').hasAttribute('bleed')).toBe(false);
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});
