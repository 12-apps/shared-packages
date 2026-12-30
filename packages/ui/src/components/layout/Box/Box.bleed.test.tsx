import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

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

const END = (gutter: number): string =>
  `margin-right:calc(-1*max(${String(gutter)}px,var(--app-frame-end-room,0px)));padding-right:max(${String(gutter)}px,var(--app-frame-end-room,0px));`;

describe('Box bleed="end" (web)', () => {
  it("runs out by the larger of the page gutter and Main's end room, 16px on a phone and 24px from md", () => {
    render(
      <AppFrame.Main endRoom="var(--tab-room, 0px)">
        <Box bleed="end" dataTestId="band" />
      </AppFrame.Main>,
    );
    const rules = rulesOf('band');
    expect(rules).toMatch(/@media\(min-width:0px\)\{\.[\w-]+\{margin-right:calc\(-1\*max\(16px,var\(--app-frame-end-room,0px\)\)\);padding-right:max\(16px,var\(--app-frame-end-room,0px\)\);/);
    expect(rules).toContain(END(24));
    expect(rules).toMatch(/@media\(min-width:900px\)/);
  });

  it('wins over mr and pr, and Stack takes it too', () => {
    render(
      <>
        <Box bleed="end" mr={1} pr={1} dataTestId="both" />
        <Stack bleed="end" dataTestId="stack" />
      </>,
    );
    const both = rulesOf('both');
    expect(both.lastIndexOf(END(16))).toBeGreaterThan(both.indexOf('margin-right:8px'));
    expect(rulesOf('stack')).toContain(END(16));
  });

  it('writes nothing on a box that does not ask', () => {
    render(<Box mr={1} dataTestId="plain" />);
    expect(rulesOf('plain')).not.toContain('--app-frame-end-room');
  });
});
