/**
 * WHAT IS TYPED IN A FIELD IS INKED FOR THE GROUND THE FIELD PAINTS (FUT-8028): on a paper of its own the text and
 * the placeholder are the page's, whatever surface is round the field.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { BoxInput } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme, type UiThemeOptions } from '../../../tokens/theme';
import type { BoxBaseProps } from '../Box/Box.base';
import { Box } from '../Box/Box.native';
import { Card } from '../Card/Card.native';

const THEMES: Record<string, UiThemeOptions> = { light: {}, dark: { mode: 'dark' }, 'dark at 7': { mode: 'dark', contrast: { text: 7 } } };

describe.each(Object.entries(THEMES))('a BoxInput with a ground of its own (native), %s', (_name, options) => {
  afterEach(cleanup);
  const theme = createUiTheme(options);
  const { text } = theme.contrast;
  const SURFACES: Record<string, (field: React.JSX.Element) => React.JSX.Element> = {
    'on the page': (field) => field,
    'in a clickable gradient Card': (field) => <Card variant="gradient" interactive>{field}</Card>,
    'in a Box a role fills': (field) => <Box bg="primary">{field}</Box>,
  };

  const inks = (at: (field: React.JSX.Element) => React.JSX.Element, bg?: BoxBaseProps['bg']) => {
    render(<UiProvider theme={theme}>{at(<BoxInput aria-label="Email" placeholder="Email" {...(bg ? { bg } : {})} />)}</UiProvider>);
    const field = screen.getByRole('textbox');
    const { color, backgroundColor } = getComputedStyle(field);
    const placeholder = field.style.getPropertyValue('--placeholderTextColor') || getComputedStyle(field).getPropertyValue('--placeholderTextColor');
    cleanup();
    return { typed: color, placeholder, ground: backgroundColor };
  };

  describe.each(Object.entries(SURFACES))('%s', (_where, at) => {
    it.each(['paper', 'default'] as const)('on %s, is inked as on the page', (bg) => {
      const page = inks(SURFACES['on the page']!, bg);
      const here = inks(at, bg);
      expect(here).toEqual(page);
      expect(page.placeholder).not.toBe('');
      expect(exactSeen(here.typed, here.ground)).toBeGreaterThanOrEqual(text);
    });
  });
});
