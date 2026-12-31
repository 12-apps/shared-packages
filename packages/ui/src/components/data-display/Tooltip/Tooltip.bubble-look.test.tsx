import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Tooltip } from './Tooltip';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { getContrastRatio } from '../../../tokens/color';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { Text } from '../../typography/Text/Text';
import { InteractiveTooltip } from '../InteractiveTooltip/InteractiveTooltip';

interface Look { variant?: 'default' | 'dark' | 'light' | 'glass'; glow?: boolean; pulse?: boolean }

const DEEP = '#1a237e';
const HINTS = {
  Tooltip: (look: Look, words: React.ReactNode) => <Tooltip open dataTestId="hint" title={words} {...look}><span>?</span></Tooltip>,
  InteractiveTooltip: (look: Look, words: React.ReactNode) => (
    <InteractiveTooltip open dataTestId="hint" hoverContent={words} pinnedContent={words} {...look}><span>?</span></InteractiveTooltip>
  ),
};

const styleOf = (element: HTMLElement, property: string): string => getComputedStyle(element).getPropertyValue(property);

/** What `element` reads at on the bubble, over the brand it lets through. */
const readsAt = (element: HTMLElement): number => {
  const [ground = ''] = paintedOver([styleOf(screen.getByTestId('hint-content'), 'background-color')], [DEEP]);
  const [ink = ''] = paintedOver([styleOf(element, 'color')], [ground]);
  return getContrastRatio(ink, ground);
};

describe.each(Object.entries(HINTS))('the bubble of a %s opened from a filled Box', (_name, hint) => {
  const shown = (look: Look, words: React.ReactNode, text = 7): void => {
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light', contrast: { text }, palette: { primary: DEEP } })))}>
        <Box bg="primary">{hint(look, words)}</Box>
      </ThemeProvider>,
    );
  };

  it.each(['default', 'dark', 'light', 'glass'] as const)('reads at the declared 7 in %s, a bare string and a Text', (variant) => {
    shown({ variant }, <><b>Bare</b><Text>Said</Text></>);
    expect(readsAt(screen.getByTestId('hint-content'))).toBeGreaterThanOrEqual(7);
    expect(readsAt(screen.getByText('Said'))).toBeGreaterThanOrEqual(7);
  });

  it('lights its ground for a glow and leaves the words alone', () => {
    shown({ glow: true }, 'Words');
    const bubble = screen.getByTestId('hint-content');
    expect(styleOf(bubble, 'filter')).toBe('');
    expect(styleOf(bubble, 'background-color')).toBe('rgb(35, 35, 35)');
    expect(styleOf(bubble, 'box-shadow')).toContain('0.4)');
  });

  it('grows for a pulse and never fades', () => {
    shown({ pulse: true }, 'Words');
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText);
    const frames = rules.filter((rule) => rule.startsWith('@keyframes') && rule.includes('scale(1.05)'));
    expect(styleOf(screen.getByTestId('hint-content'), 'animation')).toContain('infinite');
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.join()).not.toContain('opacity');
  });
});
