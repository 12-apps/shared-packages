import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { accentCardLook, Card } from './Card.native';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

describe('Card accent (native)', () => {
  it('resolves the web numbers: 1px divider border, 4px accent edge, 1.5x corner, 14 by 16 padding, no shadow', () => {
    expect(accentCardLook(theme, 'warning')).toEqual({
      borderWidth: 1,
      borderStyle: 'solid',
      borderColor: theme.palette.divider,
      borderLeftWidth: 4,
      borderLeftColor: theme.palette.warning.main,
      borderRadius: theme.radius.md * 1.5,
      paddingVertical: 14,
      paddingHorizontal: 16,
      backgroundColor: theme.palette.background.paper,
      boxShadow: [],
      overflow: 'visible',
    });
    expect(accentCardLook(theme, 'error', 'transparent').backgroundColor).toBe('transparent');
  });

  it('paints it over the variant and keeps aria-labelledby', () => {
    render(
      <Card accent="success" as="li" aria-labelledby="t" dataTestId="c">
        x
      </Card>,
    );
    const card = screen.getByTestId('c');
    expect(card).toHaveStyle({ borderLeftWidth: '4px', paddingTop: '14px', paddingLeft: '16px' });
    expect(card).toHaveAttribute('aria-labelledby', 't');
    expect(card.tagName).not.toBe('LI');
  });
});
