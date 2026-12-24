import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { describeRoleFill, type RoleFillParts } from './role-fill.suite';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { InteractiveTooltip } from '../../../data-display/InteractiveTooltip/InteractiveTooltip';
import { Tooltip } from '../../../data-display/Tooltip/Tooltip';
import { Button } from '../../../form/Button/Button';
import { Text } from '../../../typography/Text/Text';
import { AnimatedIcon } from '../../../utility/AnimatedIcon/AnimatedIcon';
import { Portal } from '../../../utility/Portal/Portal';
import { Card } from '../../Card/Card';
import { Box } from '../Box';

const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={React.useMemo(() => createTheme(muiThemeOptionsFrom(theme)), [theme])}>{children}</ThemeProvider>
);

describeRoleFill('web', { id: 'dataTestId', Box, Text, AnimatedIcon, Button, Card, Portal, glyph: <svg />, Provider } as unknown as RoleFillParts);

describe('a tooltip over a Box a role fills (web)', () => {
  afterEach(cleanup);
  const theme = createUiTheme();
  // The other bubbles paint their own ink over a Text; the glass one leaves it.
  const danger = <Text color="danger" dataTestId="danger">a</Text>;
  const shown = (children: React.ReactNode): string => {
    cleanup();
    render(<Provider theme={theme}>{children}</Provider>);
    const trigger = screen.queryByRole('button');
    if (trigger) act(() => void fireEvent.click(trigger));
    return getComputedStyle(screen.getByTestId('danger')).color;
  };

  it('draws its content as the page does', () => {
    const tips = {
      Tooltip: <Tooltip variant="glass" title={danger} open><span>t</span></Tooltip>,
      InteractiveTooltip: <InteractiveTooltip variant="glass" hoverContent={danger} pinnedContent={danger}><button type="button">t</button></InteractiveTooltip>,
    };
    for (const [name, tip] of Object.entries(tips)) expect(shown(<Box bg="primary">{tip}</Box>), name).toBe(shown(tip));
  });
});
