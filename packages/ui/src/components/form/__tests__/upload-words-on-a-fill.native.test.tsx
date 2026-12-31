/** Native: inside a filled `Box` the words of an `UploadButton` read on the fill at rest and on the wash while pressed (FUT-8240). */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PT_BR_UPLOAD_BUTTON_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { UploadButton } from '../UploadButton/index.native';

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#111111', '#1B263B', '#F8D7A8'].flatMap((primary) => (['primary', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);
const area = <UploadButton copy={COPY} variant="dropzone" label="Send" helperText="Help" onSelect={() => undefined} pickFiles={async () => []} />;
const colorOf = (word: string): string => getComputedStyle(screen.getByText(word)).color;
const themeOf = (mode: 'light' | 'dark', primary: string) => createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) });

describe.each(CASES)('the words of a native dropzone on $bg, $mode, $primary', ({ mode, primary, bg }) => {
  const theme = themeOf(mode, primary);
  const fill = bg === 'primary' ? theme.palette.primary.main : theme.palette.text.primary;

  it('read on the fill at rest', () => {
    render(<UiProvider theme={theme}><Box bg={bg}>{area}</Box></UiProvider>);
    for (const word of ['Send', COPY.dropzoneHint, 'Help']) expect(exactSeen(colorOf(word), fill), word).toBeGreaterThanOrEqual(4.5);
    const icon = screen.getByRole('button').querySelector('[fill]:not([fill="none"])')?.getAttribute('fill') ?? '';
    expect(exactSeen(icon, fill), 'icon').toBeGreaterThanOrEqual(3);
  });

  it('read on the wash while it is pressed', async () => {
    render(<UiProvider theme={theme}><Box bg={bg}>{area}</Box></UiProvider>);
    const target = screen.getByRole('button');
    const rest = getComputedStyle(target).backgroundColor;
    fireEvent.mouseDown(target);
    await waitFor(() => expect(getComputedStyle(target).backgroundColor).not.toBe(rest));
    const wash = getComputedStyle(target).backgroundColor;
    for (const word of ['Send', COPY.dropzoneHint]) expect(exactSeen(colorOf(word), paintedOver([wash], [fill])[0] ?? ''), word).toBeGreaterThanOrEqual(4.5);
  });
});

it('are the inks of the theme on the page', () => {
  const theme = themeOf('dark', '#1B263B');
  render(<UiProvider theme={theme}>{area}</UiProvider>);
  const { primary, secondary } = theme.palette.text;
  const { paper } = theme.palette.background;
  expect(['Send', COPY.dropzoneHint, 'Help'].map((word) => exactSeen(colorOf(word), paper))).toEqual([primary, secondary, secondary].map((ink) => exactSeen(ink, paper)));
});
