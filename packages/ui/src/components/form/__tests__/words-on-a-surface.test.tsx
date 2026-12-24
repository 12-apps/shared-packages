import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { describeWordsOnASurface, type SurfaceParts } from './words-on-a-surface.suite';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { FleetRoster } from '../../data-display/FleetMap/FleetRoster';
import { NotificationStatusNotice as Notice } from '../../feedback/NotificationStatusNotice/NotificationStatusNotice';
import { StackedModal } from '../../feedback/StackedModal/StackedModal';
import { Box } from '../../layout/Box/Box';
import { Card } from '../../layout/Card/Card';
import { Text } from '../../typography/Text/Text';
import { Button } from '../Button/Button';
import { CategorySelect } from '../CategorySelect/CategorySelect';
import { FormControl, FormLabel, FormMessage } from '../Form/index';

const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={React.useMemo(() => createTheme(muiThemeOptionsFrom(theme)), [theme])}>{children}</ThemeProvider>
);

describeWordsOnASurface('web', { id: 'data-testid', stops: ['primary', 'secondary'], Provider, Box, Card, CategorySelect, FleetRoster, FormControl, FormLabel, FormMessage, Notice, Button } as unknown as SurfaceParts);

describe('a glass StackedModal opened from a gradient Card (web)', () => {
  afterEach(cleanup);

  it.each(['light', 'dark'] as const)('writes as it does on the page, %s', (mode) => {
    const look = (inCard: boolean): string[] => {
      cleanup();
      const modal = (
        <StackedModal glass open onClose={() => undefined} backLabel="voltar" navigationTitle="título" loading={false}>
          <Text color="danger" dataTestId="danger">a</Text>
          <Text color="secondary" dataTestId="muted">a</Text>
        </StackedModal>
      );
      render(<Provider theme={createUiTheme({ mode })}>{inCard ? <Card variant="gradient" interactive>{modal}</Card> : modal}</Provider>);
      return [screen.getByText('título'), screen.getByTestId('danger'), screen.getByTestId('muted')].map((node) => getComputedStyle(node).color);
    };
    expect(look(true)).toEqual(look(false));
  });
});
