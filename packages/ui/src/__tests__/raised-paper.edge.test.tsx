/**
 * A RAISED SURFACE IS TOLD FROM WHAT IS BEHIND IT BY NIGHT (FUT-7379).
 *
 * The wash MUI gave a dark paper also parted it from the page. The paper is
 * plain now and an edge does that, so each surface here is measured against the
 * page, the page under a backdrop, and a card, and must stand out as well as it
 * did washed. A contrast test of the words alone cannot see it.
 */
import getOverlayAlpha from '@mui/material/styles/getOverlayAlpha.js';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { over, paintedEdge, paintedGround, paintedImage, washedGround, winning } from './painted-ground';
import { answerTheRunner, anchor, day, night, noop, open, openCombobox, openContext, options, plain, SURFACES, type Theme } from './raised-surfaces';
import { CarouselSlide } from '../components/data-display/Carousel/Carousel.slide';
import { focusDialogInPlace } from '../components/feedback/Dialog/Dialog.focus';
import { Select } from '../components/form/Select';
import { Card } from '../components/layout/Card';
import { Dashboard } from '../components/layout/Dashboard';
import { Drawer } from '../components/layout/Drawer';
import { ContextMenu } from '../components/navigation/ContextMenu';
import { DropdownMenu } from '../components/navigation/DropdownMenu';
import { createTheme } from '../mui/styles';
import { decomposeColor, getContrastRatio } from '../tokens/color';
import { DIALOG_ELEVATION, raisedEdge } from '../utils/raised-paper';
import { overlayAlpha, raisedEdgeColor } from '../tokens/raised-paper.core';

afterEach(async () => {
  cleanup();
  document.body.replaceChildren();
  await answerTheRunner();
});

/** What a surface can be drawn over: the page, the page under MUI's backdrop and a card. */
const behinds = ({ palette: { background } }: Theme): Array<[string, string]> => [
  ['page', background.default],
  ['backdrop', over(background.default, 'rgba(0, 0, 0, 0.5)')],
  ['card', over(background.paper, `rgba(255, 255, 255, ${overlayAlpha(1)})`)],
];

/** Where `paper` stands out less than its washed self did, by what is behind it. */
function losses(paper: HTMLElement, theme: Theme): Array<{ name: string; now: number; before: number }> {
  return behinds(theme).flatMap(([name, behind]) => {
    const ground = paintedGround(paper, behind);
    const edge = paintedEdge(paper, ground) ?? ground;
    const now = Math.max(getContrastRatio(ground, behind), getContrastRatio(edge, behind));
    const before = getContrastRatio(washedGround(paper, behind), behind);
    return now < before - 0.01 ? [{ name, now, before }] : [];
  });
}

const slide = <CarouselSlide item={{ id: 'a', title: 'Alpha', content: 'x' }} index={0} isActive clickable={false} variant="cards" ground={{}} onSelect={noop} />;
const EDGED: typeof SURFACES = [...SURFACES, ['Carousel slide', slide]];

describe.each([['plain', plain], ['night', night]] as const)('the edge of a raised surface, %s theme', (_theme, theme) => {
  // A dialog over the whole screen has nothing behind it to be told from.
  // A glass pane takes on what it is over, so it is held on the page and the backdrop it opens on, not on a card.
  it.each(EDGED.filter(([name]) => name !== 'Dialog fullscreen'))('%s stands out as well as it did washed', (name, element, act) => {
    const lost = losses(open(theme, element, act), theme);
    expect(name.includes('glass') ? lost.filter(({ name: behind }) => behind !== 'card') : lost).toEqual([]);
  });
});

describe('the edge of a panel that holds the focus', () => {
  const PANELS = EDGED.filter(([name]) => ['StackedModal', 'UsableModal'].includes(name));
  const focused = async (theme: Theme, element: ReactElement): Promise<HTMLElement> => {
    const paper = open(theme, element);
    focusDialogInPlace(paper, { trapped: true, loading: true });
    await waitFor(() => expect(paper).toHaveFocus());
    return paper;
  };

  it.each(PANELS)('%s: keeps its edge by night', async (_name, element) => {
    // The computed outline, which a ring taken off inline would win over.
    const edge = decomposeColor(raisedEdgeColor(night.palette.background.paper, DIALOG_ELEVATION)).values.slice(0, 3);
    expect(getComputedStyle(await focused(night, element)).outline).toMatch(new RegExp(`1px solid .*${edge.join(', ?')}`));
  });

  it.each(PANELS)('%s: has no ring by day', async (_name, element) => {
    expect(getComputedStyle(await focused(day, element)).outline).toMatch(/^(none|0px|0)/);
  });
});

describe('the edge is for the night alone', () => {
  it.each(EDGED)('%s: by day there is no outline', (_name, element, act) => {
    expect(winning(open(day, element, act), ['outline'])).not.toMatch(/#|rgb/);
  });

  it.each([1, 8, 16, 24] as const)('reads MUI own overlay at elevation %i', (elevation) => {
    expect(overlayAlpha(elevation)).toBeCloseTo(Number(getOverlayAlpha(elevation)), 5);
  });

  it('a persistent drawer is docked by a border of its own, and has no outline', () => {
    const element = <Drawer open variant="left" persistent onClose={noop}>x</Drawer>;
    expect(winning(open(night, element), ['outline'])).not.toMatch(/#|rgb/);
  });

  it.each(EDGED.filter(([name]) => ['Autocomplete', 'Carousel slide'].includes(name)))('%s: draws it inside, where a parent would clip it', (_name, element, act) => {
    expect(winning(open(night, element, act), ['outline-offset'])).toMatch(/^-1/);
  });

  it('gives a paper that is a CSS variable no edge, and does not throw', () => {
    expect(raisedEdge(night, 8, { ground: 'var(--paper)' })).toEqual({});
  });
});

const IMAGE = 'linear-gradient(red, blue)';
const themed = createTheme({ ...night, components: { MuiPaper: { styleOverrides: { root: { backgroundImage: IMAGE } } } } }) as Theme;

describe('an image somebody gave the paper is still drawn', () => {
  it('from a caller of Select', () => {
    const element = <Select options={options} MenuProps={{ slotProps: { paper: { sx: { backgroundImage: IMAGE } } } }} />;
    expect(paintedImage(open(night, element, openCombobox))).toBe(IMAGE);
  });

  it.each(SURFACES.filter(([name]) => ['Select', 'DropdownMenu default', 'Dialog default', 'Popover default', 'Drawer left'].includes(name)))(
    'from a theme rule on MuiPaper: %s',
    (_name, element, act) => {
      expect(paintedImage(open(themed, element, act))).toBe(IMAGE);
    },
  );
});

describe('a card inside a popup keeps the lift that separates it', () => {
  const held = [{ id: 'a', label: (<Card>x</Card>) as unknown as string }];
  it.each<[string, ReactElement, (() => void)?]>([
    ['DropdownMenu', <DropdownMenu open anchorEl={anchor} items={held} onClose={noop} />],
    ['ContextMenu', <ContextMenu items={held}><i data-testid="open" /></ContextMenu>, openContext],
    ['a popup of MUI own', <Dashboard testIdPrefix="d"><Dashboard.Info title="T" ariaLabel="Info"><Card>x</Card></Dashboard.Info></Dashboard>, () => void fireEvent.click(screen.getByRole('button', { name: 'Info' }))],
  ])('%s', (_name, element, act) => {
    // The last paper is the card, inside the menu's own.
    const card = open(night, element, act);
    expect(card.parentElement?.closest('.MuiPaper-root')).not.toBeNull();
    expect(paintedImage(card)).toContain('--Paper-overlay');
  });

  it.each<[string, string, ReactElement, (() => void)?]>([
    ['DropdownMenu', '11.25rem', <DropdownMenu open anchorEl={anchor} items={held} onClose={noop} />],
    ['ContextMenu', '10rem', <ContextMenu items={held}><i data-testid="open" /></ContextMenu>, openContext],
  ])('%s: and the least width it has always had', (_name, least, element, act) => {
    expect(getComputedStyle(open(day, element, act)).minWidth).toBe(least);
  });
});
