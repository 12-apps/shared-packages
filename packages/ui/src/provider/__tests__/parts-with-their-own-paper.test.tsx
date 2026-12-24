/**
 * THE WEB PARTS THAT LAY A PAPER OR A FILL OF THEIR OWN INSIDE A FILLED SURFACE (FUT-8028): what they hold is read on
 * the ground that shows, at rest and with everything under the pointer. The native ones are in the twin of this file.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Button } from '../../components/form/Button/Button';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../../components/layout/Accordion/Accordion';
import { Box } from '../../components/layout/Box/Box';
import { inkOf, seenUnder } from '../../components/layout/Card/__tests__/own-ground-marks.suite';
import { Card } from '../../components/layout/Card/Card';
import { SettingsStatusWord } from '../../components/layout/SettingsLayout/SettingsStatusMarker';
import { Text } from '../../components/typography/Text/Text';
import { exactSeen } from '../../tokens/__tests__/measure';
import { createUiTheme, type UiThemeOptions } from '../../tokens/theme';
import { UiProvider } from '../UiProvider';

const MODES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
];
const STATES = ['at rest', 'hovered'] as const;
type State = (typeof STATES)[number];

const inCard = (part: React.ReactElement) => <Card variant="gradient" interactive>{part}</Card>;
const inBox = (part: React.ReactElement) => <Box bg="inverse">{part}</Box>;

/** Puts everything under the pointer, or takes it away: jsdom has none, so each hover rule is made to hold for good. */
const pointer = (from: string, to: string): void => {
  for (const sheet of document.querySelectorAll('style')) sheet.textContent = (sheet.textContent ?? '').replaceAll(from, to);
};
const EVERYWHERE = ':not(.never)';

/** The lowest contrast of the word `label` over every ground that shows under it. */
const lowest = (options: UiThemeOptions, drawn: React.ReactElement, label: string, state: State): number => {
  const ui = createUiTheme(options);
  render(<UiProvider theme={ui}>{drawn}</UiProvider>);
  if (state === 'hovered') pointer(':hover', EVERYWHERE);
  const word = screen.getByText(label);
  return Math.min(...seenUnder(word, ui.palette.background.default).map((ground) => exactSeen(inkOf(word), ground)));
};

const accordion = (variant: 'default' | 'glass') => (
  <Accordion variant={variant} defaultExpanded>
    <AccordionSummary><Text>summary</Text></AccordionSummary>
    <AccordionDetails><Text color="secondary">muted</Text><Text color="primary">accent</Text></AccordionDetails>
    <AccordionActions><span>bare</span><Text color="secondary">action</Text></AccordionActions>
  </Accordion>
);

afterEach(() => {
  cleanup();
  pointer(EVERYWHERE, ':hover');
});

describe.each(MODES)('%s, on a clickable gradient Card', (_mode, options) => {
  const { text } = createUiTheme(options).contrast;

  describe.each(STATES)('%s', (state) => {
    it.each(['summary', 'muted', 'accent', 'bare', 'action'])('keeps "%s" of a glass accordion readable', (label) => {
      expect(lowest(options, inCard(accordion('glass')), label, state)).toBeGreaterThanOrEqual(text);
    });

    it.each(['summary', 'muted'])('keeps "%s" of a plain accordion on its paper', (label) => {
      expect(lowest(options, inCard(accordion('default')), label, state)).toBeGreaterThanOrEqual(text);
    });

    it('keeps the word of a section that needs attention readable', () => {
      expect(lowest(options, inCard(<SettingsStatusWord text="Pendente" />), 'Pendente', state)).toBeGreaterThanOrEqual(text);
    });
  });
});

describe.each(MODES)('%s, a disabled gradient Button', (_mode, options) => {
  const button = <Button disabled variant="gradient" icon={<Text ink="onFill">glyph</Text>}>label</Button>;

  it.each([['a clickable gradient Card', inCard], ['an inverse Box', inBox]] as const)('inks its icon for the gradient it keeps, on %s', (_name, on) => {
    expect(lowest(options, on(button), 'glyph', 'at rest')).toBeGreaterThanOrEqual(createUiTheme(options).contrast.nonText);
  });
});
