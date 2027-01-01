/** The marks and words of the small cards, at the ratio the theme declares on what lies under each (FUT-8236). */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { sheen } from '../../../tokens/ink';
import { paintedBy } from '../../../tokens/page-around';
import { raisedEdgeColor } from '../../../tokens/raised-paper.core';
import { createUiTheme } from '../../../tokens/theme';
import { countBadgeSx } from '../../feedback/SequenceResolver/SequenceResolver.styles';
import { glyphColor, metallicGreys } from '../../utility/AnimatedIcon/AnimatedIcon.base';
import { installPromptStyles } from '../../utility/InstallPrompt/InstallPrompt.styles';
import { Ledger } from '../CardKit/list-card-parts';
import { LazyImage } from '../LazyImage/LazyImage';
import { SectionOnboarding } from '../SectionOnboarding/SectionOnboarding';
import { StatusMark } from '../StatusMark/StatusMark';
import { StepCardList } from '../StepCardList/StepCardList';
import { onStepCard } from '../StepCardList/StepCardList.ink';

const FILLS = ['#6366f1', '#1b2a4a', '#fdf3d8'];
const TONES = ['success', 'warning', 'error', 'info', 'neutral'] as const;
/** Colours a host states: one too light for a light page, one too dark for a dark page. */
const STATED = ['#ffe082', '#1a237e', '#808080'];
const LEVELS = [
  { text: 4.5, nonText: 3 },
  { text: 7, nonText: 4.5 },
];
/** A middle tone can leave no colour that makes the ratio: then it is the best there is. */
const reachable = (grounds: string[], min: number): number => Math.min(min, Math.max(...['#ffffff', '#000000'].map((ink) => worstRatio(ink, grounds, min))));
const cases = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.map((contrast) => {
    const ui = createUiTheme({ mode, contrast });
    return [`${mode} at ${contrast.text}`, { mode, ui, mui: createTheme(muiThemeOptionsFrom(ui)), ...contrast }] as const;
  }),
);

/** The picture waits out of view: nothing is fetched. */
vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });

afterEach(cleanup);

describe.each(cases)('the small cards, %s', (_name, { mode, ui, mui, text, nonText }) => {
  const page = [mui.palette.background.default, mui.palette.background.paper];
  const around = [[mui, page], ...FILLS.map((fill) => [paintedBy(mui, { own: [fill] }), [fill]])] as [typeof mui, string[]][];
  const holds = (ink: string, grounds: string[], min: number, what: string): void =>
    expect(worstRatio(ink, grounds, min), `${what}: ${ink} on ${grounds.join(', ')}`).toBeGreaterThanOrEqual(reachable(grounds, min));

  it.each(TONES)('draws the %s status mark on the page and in a filled Box', (tone) => {
    for (const [theme, grounds] of around) {
      render(
        <ThemeProvider theme={theme}>
          <StatusMark tone={tone} data-testid="dot" />
          <StatusMark tone={tone} glyph="!" data-testid="glyph" />
        </ThemeProvider>,
      );
      holds(getComputedStyle(screen.getByTestId('dot')).backgroundColor, grounds, nonText, tone);
      const glyph = getComputedStyle(screen.getByTestId('glyph'));
      holds(glyph.color, paintedOver([glyph.backgroundColor], grounds), text, `${tone} glyph`);
      cleanup();
    }
  });

  it('draws the spinner of a picture on its own ground, in its colour or the one stated', () => {
    for (const [theme, grounds] of around) {
      for (const color of [undefined, ...STATED]) {
        render(
          <ThemeProvider theme={theme}>
            <LazyImage src="/p.png" alt="p" loadingState="spinner" spinnerProps={{ color }} />
          </ThemeProvider>,
        );
        holds(getComputedStyle(screen.getByRole('progressbar')).color, paintedOver([sheen(theme, 0.8)], grounds), nonText, `spinner ${color}`);
        cleanup();
      }
    }
  });

  it('draws an animated glyph in the colour stated, held on its face', () => {
    for (const theme of [mui, ui]) {
      const { primary, secondary } = theme.palette;
      const faces = [
        [{}, page],
        [{ gradient: true }, [primary.main, secondary.main]],
        [{ metallic: true }, metallicGreys(theme)],
      ] as const;
      for (const color of STATED) for (const [flags, face] of faces) holds(glyphColor(flags, theme, color), [...face], nonText, `${color} ${Object.keys(flags)}`);
    }
    for (const [theme, grounds] of around) holds(glyphColor({}, theme), grounds, nonText, 'the default glyph');
  });

  it('holds a word and a mark of a step on its card, at rest and hovered', () => {
    const paper = mui.palette.background.paper;
    const papers = mode === 'dark' ? [paper, raisedEdgeColor(paper, 1)] : [paper];
    const card = [...papers, ...paintedOver([mui.palette.action.hover], papers)];
    for (const role of [mui.palette.primary, mui.palette.error]) {
      holds(onStepCard(mui, role.main), card, text, 'word');
      holds(onStepCard(mui, role.main, 'nonText'), card, nonText, 'mark');
    }
  });

  it('writes the count of a kind, and draws the icon of the install prompt, on its own ground', () => {
    for (const [theme, grounds] of around) {
      const badge = countBadgeSx(theme);
      holds(badge.color, paintedOver([badge.bgcolor], grounds), text, 'count');
      const prompt = installPromptStyles(theme);
      const { color } = prompt['.install-prompt-icon'] as { color: string };
      holds(color, paintedOver([String(prompt.backgroundColor)], grounds), nonText, 'install icon');
    }
  });

  it('leaves a stated colour that reads as it was typed', () => {
    const reads = mode === 'light' ? '#1a237e' : '#ffe082';
    expect(glyphColor({}, mui, reads)).toBe(reads);
  });

  it('writes an info line of a ledger', () => {
    render(
      <ThemeProvider theme={mui}>
        <Ledger lines={[{ label: 'Fee', value: '1', tone: 'info' }]} total={{ label: 'Total', value: '2' }} />
      </ThemeProvider>,
    );
    holds(getComputedStyle(screen.getByText('Fee').parentElement as Element).color, page, text, 'info line');
  });

  it('draws the tick of a finished section on the page and in a filled Box', () => {
    for (const [theme, grounds] of around) {
      render(
        <ThemeProvider theme={theme}>
          <SectionOnboarding status="configured" title="Menu" startLabel="Start" editLabel="Edit" collapseLabel="Close" dataTestId="section" />
        </ThemeProvider>,
      );
      const tick = screen.getByTestId('section-summary').querySelector('svg') as Element;
      holds(getComputedStyle(tick).color, grounds, nonText, 'tick');
      cleanup();
    }
  });
});

it('draws the tick of a done step in the ink that reads on the brand, where the one MUI picks does not', () => {
  const host = createTheme({ palette: { primary: { main: '#0088cc' } } });
  render(
    <ThemeProvider theme={host}>
      <StepCardList items={[{ id: 'a', title: 'A', state: 'done' }]} />
    </ThemeProvider>,
  );
  const { color, backgroundColor } = getComputedStyle(document.querySelector('[data-marker]') as Element);
  expect(worstRatio(color, [backgroundColor], 4.5)).toBeGreaterThanOrEqual(4.5);
});
