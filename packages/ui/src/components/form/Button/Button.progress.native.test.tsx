import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import { buttonProgressColors, progressPaint } from './Button.progress.colors';
import type { ButtonProgress, ButtonProps } from './Button.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();
const SENDING: ButtonProgress = { fraction: 0.5, label: 'Enviando foto · ~5 s' };

const view = (props: Partial<ButtonProps>): React.JSX.Element => (
  <UiProvider theme={theme}>
    <Button dataTestId="publish" {...props}>
      Publicar
    </Button>
  </UiProvider>
);
const button = (): HTMLElement => screen.getByTestId('publish');
/** The test ids of what the button draws, in order. */
const parts = (): (string | undefined)[] => [...button().querySelectorAll<HTMLElement>('[data-testid]')].map((part) => part.dataset.testid);
const BAR = ['publish-progress-track', 'publish-progress-fill', 'publish-progress-label'];
const fill = (): HTMLElement => screen.getByTestId('publish-progress-fill');

afterEach(() => vi.restoreAllMocks());

describe('Button progress (native)', () => {
  it('says busy and disabled, and its label replaces the children', () => {
    render(view({ progress: SENDING }));
    expect(screen.getByRole('button', { name: SENDING.label })).toBe(button());
    expect(button()).toHaveAttribute('aria-busy', 'true');
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    expect(button()).toHaveTextContent(SENDING.label);
    expect(button()).not.toHaveTextContent('Publicar');
  });

  it.each([
    [0, 0],
    [0.5, 50],
    [1, 100],
    [-0.2, 0],
    [1.4, 100],
  ])('fills %s of the track as %s %%', (fraction, percent) => {
    render(view({ progress: { ...SENDING, fraction } }));
    expect(fill()).toHaveAttribute('data-value', String(percent));
    expect(fill()).toHaveStyle({ width: `${percent}%` });
    expect(parts()).toEqual(BAR);
  });

  it('draws a spinner outside the accessible name, and no fill, with no fraction', () => {
    render(view({ progress: { fraction: null, label: 'Salvando foto…' } }));
    expect(screen.getByTestId('publish-progress-spinner').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(parts()).toEqual(['publish-progress-label', 'publish-progress-spinner']);
    expect(screen.getByRole('button', { name: 'Salvando foto…' })).toBe(button());
  });

  it('paints the track and the fill of the web, in the palette of the button', () => {
    render(view({ progress: SENDING, color: 'success', variant: 'outline' }));
    const { main, contrastText } = theme.palette.success;
    const { track, fill: done } = buttonProgressColors(main, contrastText);
    expect(button()).toHaveStyle({ backgroundColor: track });
    expect(fill()).toHaveStyle({ backgroundColor: done });
    expect(screen.getByText(SENDING.label)).toHaveStyle({ color: contrastText });
  });

  it('paints both in the number its theme declares', () => {
    const strict = createUiTheme({ contrast: { text: 7 } });
    const { main, contrastText } = strict.palette.info;
    const bar = buttonProgressColors(main, contrastText, 7);
    expect(bar.track).not.toBe(buttonProgressColors(main, contrastText).track);
    render(<UiProvider theme={strict}><Button dataTestId="publish" color="info" progress={SENDING}>Publicar</Button></UiProvider>);
    expect(button()).toHaveStyle({ backgroundColor: bar.track });
    expect(fill()).toHaveStyle({ backgroundColor: bar.fill });
  });

  it('fills a brand over its colour as typed', () => {
    const strict = createUiTheme({ contrast: { text: 7 } });
    const { primary } = strict.palette;
    const bar = progressPaint(strict, 'primary', primary);
    expect(bar.fill).not.toBe(buttonProgressColors(primary.main, primary.contrastText, 7).fill);
    render(<UiProvider theme={strict}><Button dataTestId="publish" progress={SENDING}>Publicar</Button></UiProvider>);
    expect(button()).toHaveStyle({ backgroundColor: primary.main });
    expect(fill()).toHaveStyle({ backgroundColor: bar.fill });
  });

  it('wins over loading and over disabled', () => {
    render(view({ progress: SENDING, loading: true, disabled: true, icon: <i /> }));
    expect(button()).toHaveAttribute('aria-busy', 'true');
    expect(parts()).toEqual(BAR);
    expect(button()).not.toHaveStyle({ backgroundColor: theme.palette.action.disabledBackground });
  });

  it('takes no press while it fills, and acts again once the progress is gone', () => {
    const onClick = vi.fn();
    const onPress = vi.fn();
    const { rerender } = render(view({ progress: SENDING, onClick, onPress }));
    fireEvent.click(button());
    expect(onClick).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
    rerender(view({ onClick, onPress }));
    expect(button()).toHaveAttribute('aria-busy', 'false');
    fireEvent.click(button());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps `type` and `progress` off the element, which react-native-web makes a plain button', () => {
    render(view({ progress: SENDING, type: 'submit' }));
    expect(button()).toHaveAttribute('type', 'button');
    expect(button()).not.toHaveAttribute('progress');
  });

  it('jumps to the new fraction under reduced motion', () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = vi.spyOn(Animated, 'timing');
    const { rerender } = render(view({ progress: SENDING }));
    rerender(view({ progress: { ...SENDING, fraction: 1 } }));
    expect(fill()).toHaveStyle({ width: '100%' });
    expect(timing).not.toHaveBeenCalled();
  });

  it('grows to the new fraction over 250 ms when motion is welcome', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { rerender } = render(view({ progress: SENDING }));
    await act(async () => {});
    const timing = vi.spyOn(Animated, 'timing');
    rerender(view({ progress: { ...SENDING, fraction: 1 } }));
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 100, duration: 250 }));
  });
});
