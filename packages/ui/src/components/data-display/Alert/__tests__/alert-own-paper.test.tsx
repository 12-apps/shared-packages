import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme } from '../../../../tokens/theme';
import { Card } from '../../../layout/Card/Card';
import { StatusMark } from '../../StatusMark/StatusMark';
import { Alert } from '../Alert';

afterEach(cleanup);

const VARIANTS = ['info', 'success', 'warning', 'danger'] as const;

/** What the page draws in an opaque ground of its own is what it draws there inside a filled surface too (FUT-8028). */
describe.each(['light', 'dark'] as const)('a part with its own opaque ground in a clickable gradient Card, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const look = (part: React.ReactElement, inCard: boolean, select: () => Element): string[] => {
    cleanup();
    render(<ThemeProvider theme={theme}>{inCard ? <Card variant="gradient" interactive>{part}</Card> : part}</ThemeProvider>);
    const { color, backgroundColor } = getComputedStyle(select());
    return [color, backgroundColor];
  };

  it.each(VARIANTS)('the icon and the words of a %s Alert', (variant) => {
    const part = <Alert variant={variant} title="título" data-testid="part">texto</Alert>;
    const icon = (): Element => screen.getByTestId('part').querySelector('.MuiAlert-icon') as Element;
    for (const select of [icon, () => screen.getByTestId('part'), () => screen.getByText('título')]) expect(look(part, true, select)).toEqual(look(part, false, select));
  });

  it.each(['success', 'warning', 'error', 'info'] as const)('the glyph of a %s StatusMark', (tone) => {
    const part = <StatusMark tone={tone} glyph="1" data-testid="part" />;
    const select = (): Element => screen.getByTestId('part');
    expect(look(part, true, select)).toEqual(look(part, false, select));
  });
});
