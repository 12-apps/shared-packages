/**
 * WHAT IS WRITTEN ON A RAISED SURFACE READS AT AA AT NIGHT (FUT-7379).
 *
 * MUI lightens a raised paper in dark with a white wash, and a host's inks are
 * tuned for its plain paper: on a night palette secondary text fell from 5.89:1
 * to 3.48:1 on a dialog. MUI's stock dark theme hides it (6.59:1), so every
 * surface here is opened under a host's night palette.
 */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { paintedGround, paintedImage } from './painted-ground';
import { AlertDialog } from '../components/data-display/AlertDialog';
import { CarouselSlide } from '../components/data-display/Carousel/Carousel.slide';
import { Sheet } from '../components/data-display/Sheet';
import { Dialog } from '../components/feedback/Dialog';
import { Button } from '../components/form/Button';
import { Command } from '../components/form/Command';
import { FormLabel, FormMessage } from '../components/form/Form';
import { Card } from '../components/layout/Card';
import { Text } from '../components/typography/Text';
import { getContrastRatio } from '../tokens/color';
import { day, night, noop, open, SURFACES, type Theme } from './raised-surfaces';

const AA = 4.5;

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

/** The five things an order sheet writes, in the colours the components draw. */
function inks(theme: Theme): Array<[string, string]> {
  render(
    <ThemeProvider theme={theme}>
      <Text color="secondary" dataTestId="secondary text">x</Text>
      <Text color="primary" dataTestId="primary words">x</Text>
      <Text color="danger" dataTestId="error text">x</Text>
      <Button variant="outline" dataTestId="outline button">x</Button>
      <FormLabel htmlFor="f" dataTestId="field label">x</FormLabel>
      <FormMessage error dataTestId="field error">x</FormMessage>
    </ThemeProvider>,
  );
  const read = ['secondary text', 'primary words', 'error text', 'outline button', 'field label', 'field error'].map(
    (id): [string, string] => [id, getComputedStyle(screen.getByTestId(id)).color],
  );
  cleanup();
  return read;
}

describe('a raised surface under a night palette', () => {
  it.each(SURFACES)('%s: every ink reads at AA on the ground it paints', (_name, element, act) => {
    const written = inks(night);
    const ground = paintedGround(open(night, element, act), night.palette.background.default);
    const short = written.map(([id, ink]) => ({ id, ink, ratio: getContrastRatio(ink, ground) })).filter(({ ratio }) => ratio < AA);
    expect(short, `on ${ground}`).toEqual([]);
  });
});

describe('what the plain paper leaves alone', () => {
  it.each(SURFACES)('%s: by day it is the ground it was', (name, element, act) => {
    const ground = paintedGround(open(day, element, act), day.palette.background.default);
    if (!/glass|dark/.test(name)) expect(getContrastRatio(ground, day.palette.background.paper)).toBe(1);
  });

  it.each([
    ['AlertDialog destructive', <AlertDialog open variant="destructive" title="Sure?" cancelText="No" confirmText="Yes" onClose={noop} />],
    ['Dialog gradient', <Dialog open gradient onClose={noop}>x</Dialog>],
    ['Sheet gradient', <Sheet open variant="gradient" gradient onOpenChange={noop}>x</Sheet>],
    ['Command gradient', <Command open variant="gradient" onOpenChange={noop}>x</Command>],
  ])('%s keeps its own image', (_name, element) => {
    expect(paintedImage(open(night, element))).toContain('linear-gradient');
  });

  it('a card inside a carousel is plain', () => {
    const slide = <CarouselSlide item={{ id: 'a', title: 'Alpha', content: 'x' }} index={0} isActive clickable={false} variant="cards" ground={{}} onSelect={noop} />;
    expect(paintedImage(open(night, slide))).toBe('none');
  });

  it('a card on the page keeps the lift that separates it', () => {
    expect(paintedImage(open(night, <Card>x</Card>))).toContain('--Paper-overlay');
  });
});

