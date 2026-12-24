import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { tintOf } from '../../../../tokens/declared-role';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Toast } from '../../../feedback/Toast/Toast';
import { Card } from '../../../layout/Card/Card';
import { cardGradient } from '../../../layout/Card/Card.gradient';
import { Banner } from '../../Banner/Banner';
import { Alert } from '../Alert';

afterEach(cleanup);

const at = (selector: string) => (): Element => {
  const part = screen.getByTestId('part');
  return part.querySelector(selector) ?? part;
};
const BANNERS = ['info', 'success', 'warning', 'critical'] as const;
const TOASTS = ['info', 'success', 'warning', 'error'] as const;

const PARTS: [string, React.ReactElement, () => Element, () => Element | undefined][] = [
  ...BANNERS.map((variant): (typeof PARTS)[number] => [`${variant} Banner`, <Banner key={variant} dismissLabel="fechar" variant={variant} title="título" data-testid="part" />, () => screen.getByTestId('part'), at('.banner-icon')]),
  ...TOASTS.map((variant): (typeof PARTS)[number] => [`glass ${variant} Toast`, <Toast key={variant} glass variant={variant} message="mensagem" dataTestId="part" />, () => screen.getByTestId('part'), at('.MuiAlert-icon')]),
  ['glass Alert', <Alert key="a" variant="glass" showIcon={false} title="título" data-testid="part" />, () => screen.getByText('título'), () => undefined],
];

/** What a see-through message holds reads on its wash as it shows, over every stop of the Card around it (FUT-8028). */
describe.each([['light', 4.5], ['dark', 4.5], ['light', 7], ['dark', 7]] as const)('a see-through message, %s at %s', (mode, text) => {
  const ui = createUiTheme({ mode, contrast: { text } });
  const { rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], true);
  const show = (part: React.ReactElement): void => void render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>{part}</ThemeProvider>);
  // White or black always makes 4.5 on one colour; at 7 the better of the two is all there is.
  const lowest = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
  const expectReads = (ink: string, grounds: readonly string[], min: number): void =>
    expect(lowest(ink, grounds)).toBeGreaterThanOrEqual(Math.min(min, Math.max(lowest('#fff', grounds), lowest('#000', grounds))) - 0.02);
  const groundsOf = (behind: readonly string[]): string[] => behind.map((ground) => inkOn(getComputedStyle(screen.getByTestId('part')).backgroundColor, ground));

  it.each(PARTS)('%s in a clickable gradient Card', (name, part, words, icon) => {
    const role = ui.palette[/critical|error/.test(name) ? 'danger' : ((/success|warning/.exec(name)?.[0] ?? 'info') as 'info')];
    show(<Card variant="gradient" interactive>{part}</Card>);
    const grounds = groundsOf([...rest, ...hover]);
    expectReads(getComputedStyle(words()).color, grounds, ui.contrast.text);
    const mark = icon();
    // A mark reads at the theme's number, or no lower than the role as typed did there.
    if (mark) for (const ground of grounds) expect(exactSeen(getComputedStyle(mark).color, ground)).toBeGreaterThanOrEqual(Math.min(ui.contrast.nonText, exactSeen(tintOf(role), ground)) - 0.02);
  });

  it.each(PARTS)('%s on the page', (_name, part, words) => {
    show(part);
    expectReads(getComputedStyle(words()).color, groundsOf([ui.palette.background.default, ui.palette.background.paper]), ui.contrast.text);
  });
});
