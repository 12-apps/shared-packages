/** Words in a filled Button's icon slot: calculated on the button's fill, as the ones in its label are (FUT-8028). */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { solidRole } from '../../../tokens/palette-role';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Paragraph } from '../../typography/Paragraph/Paragraph.native';

describe.each(['light', 'dark'] as const)('a muted Paragraph as the icon of a solid Button, %s', (mode) => {
  const ui = createUiTheme({ mode });
  const button = <Button color="primary" icon={<Paragraph color="secondary">palavra</Paragraph>}>Salvar</Button>;

  it.each([['on the page', button], ['in a primary Box', <Box key="box" bg="primary">{button}</Box>]])('%s: reads at the text ratio', (_where, node) => {
    render(<UiProvider theme={ui}>{node}</UiProvider>);
    const { color } = getComputedStyle(screen.getByText('palavra'));
    expect(exactSeen(color, solidRole(ui, ui.palette.primary).main)).toBeGreaterThanOrEqual(ui.contrast.text - 0.02);
  });
});
