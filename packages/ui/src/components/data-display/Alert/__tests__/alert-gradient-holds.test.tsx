import * as React from 'react';

import { describeHeldInGradient, type HeldParts } from './alert-gradient-holds.suite';
import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import type { UiTheme } from '../../../../tokens/theme';
import { Button } from '../../../form/Button/Button';
import { Box } from '../../../layout/Box/Box';
import { Card } from '../../../layout/Card/Card';
import { Text } from '../../../typography/Text/Text';
import { Alert } from '../Alert';

const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>{children}</ThemeProvider>
);

/** jsdom drops a gradient from the computed style, so its two ends are read off the rule of the Alert's own class. */
const painted = (alert: HTMLElement): string[] => {
  const css = [...document.querySelectorAll('style')].flatMap((style) => [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText)).join('\n') + document.head.textContent;
  const own = [...alert.classList].map((name) => css.split(`.${name}{`)[1]?.split('}')[0] ?? '').join(';');
  return (/linear-gradient\(135deg,([^;]*)\)/.exec(own)?.[1] ?? '').match(/rgba\([^)]*\)/g) ?? [];
};

describeHeldInGradient('web', { Provider, Box, Card, Alert, Text, Button, id: 'data-testid', moving: true, painted } as unknown as HeldParts);
