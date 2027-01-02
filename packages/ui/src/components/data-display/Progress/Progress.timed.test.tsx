import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Progress } from './Progress';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';

const theme = createTheme();
const inTheme = (ui: React.ReactElement): React.ReactElement => (
  <ThemeProvider theme={theme}>{ui}</ThemeProvider>
);
const track = (): HTMLElement => screen.getByTestId('progress-linear');
const bars = (): NodeListOf<HTMLElement> => track().querySelectorAll('.MuiLinearProgress-bar');
const barStyle = (): CSSStyleDeclaration => getComputedStyle(bars()[0] as HTMLElement);
const css = (): string =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .map((rule) => rule.cssText)
    .join('\n');
const hex = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

describe('Progress that fills by itself (web)', () => {
  // First on purpose: React reports an unknown prop once per name.
  it('keeps its own props off the element', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      render(inTheme(<Progress fillMs={3000} paused track="divider" />));
      for (const name of ['fillms', 'paused', 'track']) expect(track()).not.toHaveAttribute(name);
      expect(logged).not.toHaveBeenCalled();
    } finally {
      logged.mockRestore();
    }
  });

  it('draws one bar that runs once over the time asked for', () => {
    render(inTheme(<Progress fillMs={3000} />));
    expect(bars()).toHaveLength(1);
    expect(barStyle().animation).toMatch(/3000ms linear forwards/);
    expect(barStyle().animationPlayState).not.toBe('paused');
    expect(barStyle().transition).toBe('none');
    expect(barStyle().borderRadius).toBe('0');
  });

  it('holds the same animation while paused, in the secondary text colour, and lets it go on', () => {
    const view = render(inTheme(<Progress fillMs={3000} />));
    const running = barStyle().animation;
    const drawn = bars()[0];
    view.rerender(inTheme(<Progress fillMs={3000} paused />));
    expect(barStyle().animationPlayState).toBe('paused');
    expect(barStyle().animation).toContain(running.split(' ')[0]);
    expect(barStyle().background).toBe(hex(theme.palette.text.secondary));
    view.rerender(inTheme(<Progress fillMs={3000} />));
    expect(bars()[0]).toBe(drawn);
    expect(barStyle().animation).toBe(running);
    expect(barStyle().animationPlayState).not.toBe('paused');
  });

  it('steps once a second for someone who asked for less motion', () => {
    render(inTheme(<Progress fillMs={7000} />));
    expect(css()).toMatch(/prefers-reduced-motion: reduce[\s\S]*steps\(7\)/);
  });

  it('takes at least one step when the time is under a second', () => {
    render(inTheme(<Progress fillMs={200} />));
    expect(css()).toContain('steps(1)');
  });

  it('is hidden and reports no value, and a caller can name it instead', () => {
    const view = render(inTheme(<Progress fillMs={3000} value={40} />));
    expect(track()).toHaveAttribute('aria-hidden', 'true');
    expect(track()).not.toHaveAttribute('aria-valuenow');
    view.rerender(inTheme(<Progress fillMs={3000} aria-hidden={false} aria-label="Next" />));
    expect(screen.getByRole('progressbar', { name: 'Next' })).toBe(track());
  });

  it('draws the track in the divider or in a named colour', () => {
    const view = render(inTheme(<Progress fillMs={3000} track />));
    expect(getComputedStyle(track()).backgroundColor).toBe(hex(theme.palette.divider));
    view.rerender(inTheme(<Progress fillMs={3000} track="danger" />));
    expect(getComputedStyle(track()).backgroundColor).toBe(hex(theme.palette.error.main));
  });

  it('draws a bar with a value as before, whatever track and paused say', () => {
    const view = render(inTheme(<Progress value={40} />));
    const plain = view.container.innerHTML;
    view.rerender(inTheme(<Progress value={40} track paused />));
    expect(view.container.innerHTML).toBe(plain);
  });
});

describe('Progress that fills by itself over a track no ratio can be read from (web)', () => {
  // The track is a see-through share of the primary: what shows through it is the fill of the Box.
  it.each((['light', 'dark'] as const).flatMap((mode) => (['danger', 'success', 'info'] as const).map((bg) => [mode, bg] as const)))(
    'holds the paused bar on the fill, %s, on a %s Box',
    (mode, bg) => {
      const held = createUiTheme({ mode, contrast: { text: 7, nonText: 4.5 } });
      const mui = createTheme(muiThemeOptionsFrom(held), { palette: { primary: { main: 'color(display-p3 0 0 0)' } } });
      render(
        <ThemeProvider theme={mui}>
          <Box bg={bg} bgStep="solid" dataTestId="around">
            <Progress fillMs={3000} paused />
          </Box>
        </ThemeProvider>,
      );
      const fill = getComputedStyle(screen.getByTestId('around')).backgroundColor;
      const best = Math.max(...['#ffffff', '#000000'].map((ink) => worstRatio(ink, [fill], 21)));
      expect(worstRatio(barStyle().background, [fill], 21)).toBeGreaterThanOrEqual(Math.min(4.5, best) - 0.01);
    },
  );
});

describe('Progress whose fillMs changes (web)', () => {
  /** jsdom runs no CSS animation: this one holds the time a real one would have run. */
  const runs = (run: { currentTime: number | null } = { currentTime: 0 }): typeof run => {
    Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [run] });
    return run;
  };
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations');
  });

  it('keeps the place, and fills what is left at the new pace', () => {
    const run = runs();
    const view = render(inTheme(<Progress fillMs={3000} />));
    run.currentTime = 1500;
    view.rerender(inTheme(<Progress fillMs={6000} />));
    expect(run.currentTime).toBe(3000);
    expect(barStyle().animation).toMatch(/6000ms linear forwards/);
    view.rerender(inTheme(<Progress fillMs={2000} />));
    expect(run.currentTime).toBe(1000);
  });

  it('keeps it while paused, and a pause alone does not seek', () => {
    const run = runs();
    const view = render(inTheme(<Progress fillMs={6000} />));
    run.currentTime = 1500;
    view.rerender(inTheme(<Progress fillMs={6000} paused />));
    expect(run.currentTime).toBe(1500);
    view.rerender(inTheme(<Progress fillMs={2000} paused />));
    expect(run.currentTime).toBe(500);
  });

  it('stays full once full, also after a while with a value', () => {
    const run = runs();
    const view = render(inTheme(<Progress fillMs={3000} />));
    run.currentTime = 3000;
    view.rerender(inTheme(<Progress value={30} />));
    run.currentTime = 0;
    view.rerender(inTheme(<Progress fillMs={5000} />));
    expect(run.currentTime).toBe(5000);
  });

  it('keeps the last place it read when the animation is gone', () => {
    const run = runs();
    const view = render(inTheme(<Progress fillMs={3000} />));
    run.currentTime = 1500;
    view.rerender(inTheme(<Progress fillMs={6000} />));
    run.currentTime = null;
    view.rerender(inTheme(<Progress fillMs={2000} />));
    expect(run.currentTime).toBe(1000);
  });

  describe('and that was hidden (display: none)', () => {
    /** Under `display: none` a bar has no animation; shown, it has a new one, and says so. */
    const hides = (): { show: (currentTime: number) => { currentTime: number | null }; hide: () => void } => {
      const drawn: { currentTime: number | null }[] = [];
      Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [...drawn] });
      return {
        show: (currentTime) => {
          const run = { currentTime };
          drawn.push(run);
          fireEvent.animationStart(bars()[0] as HTMLElement);
          return run;
        },
        hide: () => drawn.splice(0).forEach((run) => Object.assign(run, { currentTime: null })),
      };
    };

    it('keeps the place of a bar with no animation at mount', () => {
      const { show } = hides();
      const view = render(inTheme(<Progress fillMs={4000} />));
      const run = show(2000);
      view.rerender(inTheme(<Progress fillMs={8000} />));
      expect(run.currentTime).toBe(4000);
    });

    it('keeps the place of a bar whose animation was replaced', () => {
      const { show, hide } = hides();
      const view = render(inTheme(<Progress fillMs={4000} />));
      show(1000);
      hide();
      const run = show(2000);
      view.rerender(inTheme(<Progress fillMs={8000} />));
      expect(run.currentTime).toBe(4000);
    });

    it('keeps it after a while with a value too', () => {
      const { show, hide } = hides();
      const view = render(inTheme(<Progress fillMs={4000} />));
      show(1000);
      hide();
      show(2000);
      // The class that ran the animation is gone by the time the effect ends.
      Object.defineProperty(HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [] });
      view.rerender(inTheme(<Progress value={30} />));
      const again = runs();
      view.rerender(inTheme(<Progress fillMs={8000} />));
      expect(again.currentTime).toBe(4000);
    });

    it('stops listening once the bar has a value', () => {
      const view = render(inTheme(<Progress fillMs={4000} />));
      const ends = vi.spyOn(track(), 'removeEventListener');
      view.rerender(inTheme(<Progress value={30} />));
      expect(ends).toHaveBeenCalledWith('animationstart', expect.any(Function));
    });

    it('takes a change of fillMs while it is hidden', () => {
      const { show, hide } = hides();
      const view = render(inTheme(<Progress fillMs={4000} />));
      show(1000);
      hide();
      view.rerender(inTheme(<Progress fillMs={8000} />));
      const run = show(2000);
      view.rerender(inTheme(<Progress fillMs={4000} />));
      expect(run.currentTime).toBe(1000);
    });
  });

  it('counts a bar with no time to fill as full', () => {
    const run = runs();
    const view = render(inTheme(<Progress fillMs={0} />));
    view.rerender(inTheme(<Progress fillMs={4000} />));
    expect(run.currentTime).toBe(4000);
  });

  it('keeps the steps it started with for someone who asked for less motion', () => {
    const view = render(inTheme(<Progress fillMs={9000} />));
    view.rerender(inTheme(<Progress fillMs={4321} />));
    expect(css()).toMatch(/4321ms[\s\S]*prefers-reduced-motion: reduce[^}]*steps\(9\)/);
    expect(track()).not.toHaveAttribute('steps');
  });
});
