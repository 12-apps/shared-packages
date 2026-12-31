import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Banner, bannerHue, bannerSurface } from './Banner.native';
import { BANNER_CONTROL_MIN } from './Banner.metrics';
import { alpha } from '../../../tokens/color';
import { bannerNotice } from '../../../tokens/notice';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web: `testID` is `data-testid`, styles land
 * inline. jsdom lays nothing out, so `useWindowDimensions()` reports a 0-wide
 * window: a rendered banner is in its phone layout here, exactly as on a
 * phone. The wide row goes through `bannerSurface` with `stacked: false`.
 */
const theme = createUiTheme();

function renderBanner(onDismiss = vi.fn(), onAction = vi.fn()) {
  render(
    <Banner
      variant="warning"
      title="Você veio de Aparelhos"
      description="Termine aqui e volte."
      dismissible
      dismissLabel="Fechar"
      onDismiss={onDismiss}
      actions={[{ label: 'Voltar para Aparelhos', onClick: onAction, variant: 'primary' }]}
      dataTestId="return"
    />,
  );
  return { onDismiss, onAction };
}

describe('Banner (native)', () => {
  it('announces a warning as an alert and paints the hue wash and hairline', () => {
    renderBanner();
    const root = screen.getByRole('alert');
    expect(root).toHaveAttribute('data-testid', 'return');
    expect(root).toHaveAttribute('aria-atomic', 'true');
    expect(root).toHaveAttribute('tabindex', '0');
    const surface = bannerSurface(theme, bannerNotice(theme, theme.palette.warning), false);
    expect(surface.backgroundColor).toBe(alpha(theme.palette.warning.main, 0.1));
    expect(surface.borderColor).toBe(alpha(theme.palette.warning.main, 0.2));
    expect(screen.getByTestId('return-title')).toHaveTextContent('Você veio de Aparelhos');
    expect(screen.getByTestId('return-message')).toHaveTextContent('Termine aqui e volte.');
  });

  it('runs the action, and the X removes the banner and tells the caller', async () => {
    const { onDismiss, onAction } = renderBanner();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar para Aparelhos' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('return')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('return')).not.toBeInTheDocument());
  });

  it('keeps every control at least 40px, and the label as written', () => {
    renderBanner();
    expect(screen.getByTestId('return-close')).toHaveStyle({ width: `${BANNER_CONTROL_MIN}px`, height: `${BANNER_CONTROL_MIN}px` });
    expect(screen.getByTestId('return-action')).toHaveStyle({ minHeight: `${BANNER_CONTROL_MIN}px` });
    expect(screen.getByRole('button', { name: 'Voltar para Aparelhos' })).toHaveTextContent('Voltar para Aparelhos');
  });

  it('below 600px stacks: the sentence first, then the action, then the X', () => {
    renderBanner();
    const root = screen.getByTestId('return');
    expect(root).toHaveStyle({ flexDirection: 'column' });
    const title = screen.getByTestId('return-title');
    const action = screen.getByTestId('return-action');
    const close = screen.getByTestId('return-close');
    expect(title.compareDocumentPosition(action)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(action.compareDocumentPosition(close)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('at 600px and up is one row', () => {
    const info = bannerNotice(theme, theme.palette.info);
    expect(bannerSurface(theme, info, false).flexDirection).toBe('row');
    expect(bannerSurface(theme, info, true).flexDirection).toBe('column');
  });

  it('announces info politely as a status, with the variant icon and the ink pulled toward the mode', () => {
    render(<Banner title="Oi" dismissLabel="Fechar" />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByTestId('banner-icon')).toBeInTheDocument();
    expect(screen.getByText('Oi')).toHaveStyle({ color: bannerNotice(theme, theme.palette.info).inks.rest.word });
    expect(bannerNotice(theme, theme.palette.info).inks.rest.word).not.toBe(theme.palette.info.main);
    expect(bannerHue(theme, 'critical')).toBe(theme.palette.danger);
  });
});
