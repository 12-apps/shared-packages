import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Toast } from '../../../feedback/Toast/Toast.native';
import { cardGradient } from '../../../layout/Card/Card.gradient';
import { Card } from '../../../layout/Card/Card.native';
import { Banner } from '../../Banner/Banner.native';

afterEach(cleanup);

const BANNERS = ['info', 'success', 'warning', 'critical'] as const;
const TOASTS = ['info', 'success', 'warning', 'error'] as const;

/** What a see-through message holds reads on its wash as it shows, over every stop of the Card around it (FUT-8028). */
describe.each(['light', 'dark'] as const)('messages in a clickable gradient Card, %s (native)', (mode) => {
  const ui = createUiTheme({ mode });
  const { rest, hover } = cardGradient(ui, [ui.palette.primary], true);
  const show = (part: React.ReactElement, inCard: boolean): void => {
    cleanup();
    render(<UiProvider theme={ui}>{inCard ? <Card variant="gradient" interactive>{part}</Card> : part}</UiProvider>);
  };

  it.each(BANNERS)('the words of a %s Banner', (variant) => {
    const part = <Banner dismissLabel="fechar" variant={variant} title="título" testID="part" />;
    show(part, true);
    const wash = getComputedStyle(screen.getByTestId('part')).backgroundColor;
    const grounds = [...rest, ...hover].map((stop) => inkOn(wash, stop));
    const lowest = (ink: string): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
    // Where neither white nor black makes the number on every stop, the better of the two is all there is.
    expect(lowest(getComputedStyle(screen.getByText('título')).color)).toBeGreaterThanOrEqual(Math.min(ui.contrast.text, Math.max(lowest('#fff'), lowest('#000'))) - 0.02);
  });

  it.each(TOASTS.flatMap((variant) => [[variant, false], [variant, true]] as const))('a %s Toast is the page drawing, glass %s', (variant, glass) => {
    const part = <Toast variant={variant} glass={glass} message="mensagem" testID="part" />;
    const look = (): string[] =>
      [screen.getByTestId('part'), ...screen.getByTestId('part').querySelectorAll('*')].map((node) => `${getComputedStyle(node).color} ${getComputedStyle(node).backgroundColor}`);
    show(part, false);
    const page = look();
    show(part, true);
    expect(look()).toEqual(page);
  });
});
