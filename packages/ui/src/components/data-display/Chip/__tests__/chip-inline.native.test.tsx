/**
 * `inline`, `labelSize` and `weight="extrabold"` on the native Chip (FUT-7083):
 * the same numbers the web pill draws, the raise as a shift up.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Chip } from '../Chip.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';

/** A colour as the browser writes it. */
const rgb = (color: string): string => Object.assign(document.createElement('i'), { style: `color: ${color}` }).style.color;

describe('Chip inline (native)', () => {
  it('draws an outlined inline pill with a 2px ring in the label ink, its gap, raise and padding', () => {
    render(<Chip label="Cancelado" variant="outlined" color="danger" inline labelSize={22} weight="extrabold" testID="cancelled" />);
    const { style } = screen.getByTestId('cancelled');
    expect([style.borderTopWidth, style.marginLeft, style.transform, style.paddingLeft, style.paddingRight]).toEqual([
      '2px', '10px', 'translateY(-4px)', '12px', '12px',
    ]);
    const label = screen.getByTestId('cancelled-label').style;
    expect([label.fontSize, label.fontWeight, label.paddingLeft]).toEqual(['22px', '800', '0px']);
    expect(style.borderTopColor).toBe(label.color);
  });

  /** The ring, the label and the delete glyph, as drawn. */
  const seen = () => ({
    ring: screen.getByTestId('chip').style.borderTopColor,
    label: screen.getByTestId('chip-label').style.color,
    glyph: rgb(screen.getByTestId('chip-delete').querySelector('[fill]')?.getAttribute('fill') ?? ''),
  });

  it.each(['light', 'dark'] as const)("held down, keeps the ring in the label's ink, and a dashed one in the delete glyph's, %s", async (mode) => {
    const theme = createUiTheme({ mode });
    for (const [look, twin] of [[{}, 'label'], [{ selected: true }, 'label'], [{ dashed: true }, 'glyph']] as const) {
      const pressed = vi.fn();
      const chip = <Chip label="a" variant="outlined" inline {...look} onPress={() => undefined} onPressIn={pressed} deletable testID="chip" />;
      const { unmount } = render(<UiProvider theme={theme}>{chip}</UiProvider>);
      const rest = seen();
      expect(rest.label, 'the two inks differ, or the case proves nothing').not.toBe(rest.glyph);
      expect(rest.ring, `${JSON.stringify(look)} at rest`).toBe(rest[twin]);
      fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
      await waitFor(() => expect(pressed).toHaveBeenCalled());
      if (!('selected' in look)) expect(seen().label, 'the press moves the ink').not.toBe(rest.label);
      expect(seen().ring, `${JSON.stringify(look)} held down`).toBe(seen()[twin]);
      unmount();
    }
  });

  it("held down, keeps the border colour of the caller's own style", async () => {
    const pressed = vi.fn();
    render(<Chip label="a" variant="outlined" onPress={() => undefined} onPressIn={pressed} style={{ borderColor: '#123456' }} testID="chip" />);
    fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
    await waitFor(() => expect(pressed).toHaveBeenCalled());
    expect(screen.getByTestId('chip').style.borderTopColor).toBe('rgb(18, 52, 86)');
  });

  it('leaves a chip in a row as it was', () => {
    render(<Chip label="Rótulo" variant="outlined" testID="plain" />);
    const { style } = screen.getByTestId('plain');
    expect([style.borderTopWidth, style.height, style.transform]).toEqual(['1px', '32px', '']);
  });
});
