/** `wrapLabel` on the native Chip: as many lines as the label takes, the pill growing from its own height. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { themeAt } from './chip-outlined-ink.cases';
import { Chip } from '../Chip.native';
import type { ChipProps } from '../Chip.types.native';
import { Box } from '../../../layout/Box/Box.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

const draw = (props: Partial<ChipProps>) => {
  render(<Chip label="Ativo — DNS ainda não aponta para cá" testID="chip" {...props} />);
  return { pill: screen.getByTestId('chip').style, label: screen.getByTestId('chip-label').style };
};

describe('Chip wrapLabel (native)', () => {
  it.each([['sm', '24px'], ['md', '32px']] as const)('grows from its own height up and gives way in a row: %s', (size, minHeight) => {
    const { pill, label } = draw({ wrapLabel: true, size });
    expect([pill.height, pill.minHeight, pill.flexShrink, pill.maxWidth]).toEqual(['auto', minHeight, '1', '100%']);
    expect([label.paddingTop, label.paddingBottom]).toEqual(['2px', '2px']);
    // react-native-web cuts a label to one line in its class names, never in its style.
    expect(screen.getByTestId('chip-label').className).not.toMatch(/whiteSpace|textOverflow/u);
  });

  it('lets a word wider than the pill break inside it, beside an icon and a delete too', () => {
    expect(draw({ wrapLabel: true, icon: 'i', deletable: true, onDelete: () => undefined }).label.minWidth).toBe('0px');
  });

  it('keeps an inline pill\'s corners clear of its lines, and round without it', () => {
    expect(draw({ wrapLabel: true, inline: true }).pill.borderTopLeftRadius).toBe('16px');
    cleanup();
    expect(draw({ inline: true }).pill.borderTopLeftRadius).toBe('999px');
  });

  it.each([
    [{}, '16px'],
    [{ wrapLabel: true }, '16px'],
    [{ inline: true }, '999px'],
    [{ inline: true, wrapLabel: true }, '16px'],
  ] as const)('draws the line inside a pill on the pill\'s own corners, at rest and held down: %o', async (look, radius) => {
    render(
      <UiProvider theme={themeAt('light', [4.5, 3])}>
        <Box bg="warning"><Chip label="Ativo" variant="soft" color="primary" testID="chip" onPress={() => undefined} {...look} /></Box>
      </UiProvider>,
    );
    const pill = screen.getByTestId('chip').style;
    const corners = () => [pill.borderTopLeftRadius, screen.getByTestId('chip-edge').style.borderTopLeftRadius];
    expect(corners()).toEqual([radius, radius]);
    const rest = pill.backgroundColor;
    fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
    await waitFor(() => expect(pill.backgroundColor).not.toBe(rest));
    expect(corners()).toEqual([radius, radius]);
  });

  it('holds an inline pill to its label', () => {
    const { pill, label } = draw({ wrapLabel: true, inline: true });
    expect([pill.height, pill.minHeight, label.paddingLeft]).toEqual(['auto', '', '0px']);
  });

  it.each([
    [{ variant: 'filled' }],
    [{ variant: 'soft' }],
    [{ variant: 'outlined' }],
    [{ variant: 'outlined', selected: true }],
    [{ variant: 'outlined', dashed: true }],
  ] as const)('grows in the house theme and keeps the paint of its look, at rest and held down: %o', async (look) => {
    const seen = () => {
      const { backgroundColor, borderTopColor, borderTopStyle, height, minHeight } = screen.getByTestId('chip').style;
      return { paint: { backgroundColor, borderTopColor, borderTopStyle, words: screen.getByTestId('chip-label').style.color }, box: [height, minHeight] };
    };
    const house = async (props: Partial<ChipProps>) => {
      const { unmount } = render(
        <UiProvider theme={themeAt('light', [4.5, 3])}><Chip label="Ativo" color="success" testID="chip" onPress={() => undefined} {...look} {...props} /></UiProvider>,
      );
      const rest = seen();
      fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
      await waitFor(() => expect(seen().paint).not.toEqual(rest.paint));
      const held = seen();
      unmount();
      return { rest, held };
    };
    const [plain, wrapped] = [await house({}), await house({ wrapLabel: true })];
    expect([wrapped.rest.box, wrapped.held.box]).toEqual([['auto', '32px'], ['auto', '32px']]);
    expect([wrapped.rest.paint, wrapped.held.paint]).toEqual([plain.rest.paint, plain.held.paint]);
    expect(wrapped.rest.paint.words).not.toBe('');
  });

  it('leaves a chip without it on one line', () => {
    const { pill, label } = draw({});
    expect([pill.height, pill.minHeight, pill.flexShrink]).toEqual(['32px', '', '']);
    expect(screen.getByTestId('chip-label').className).toMatch(/whiteSpace|textOverflow/u);
    expect([label.paddingTop, label.minWidth]).toEqual(['', '']);
  });
});
