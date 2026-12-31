import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { AppFrame, appFrameXxsQuery, barSelector, columnSx } from './AppFrame';
import { spacingAt } from './AppFrame.base';

/** The rules written for one element's own classes, without whitespace. */
function ownRules(id: string): string {
  const css = Array.from(document.querySelectorAll('style'), (tag) => tag.textContent ?? '')
    .join('\n')
    .replace(/\s+/g, '');
  return Array.from(screen.getByTestId(id).classList)
    .map((name) => css.split(/\}(?=@|\.)/).filter((rule) => rule.includes(`.${name}`)).join('}'))
    .join('}');
}

/** Counts its own mounts, to prove crossing a width keeps the page where it was. */
function Page({ mounts }: { mounts: { count: number } }): React.JSX.Element {
  React.useEffect(() => {
    mounts.count += 1;
  }, [mounts]);
  return <p>Anotar pedido</p>;
}

function Shell({ wide, mounts }: { wide: boolean; mounts: { count: number } }): React.JSX.Element {
  return (
    <AppFrame direction={wide ? 'column' : 'row'} dataTestId="frame">
      <AppFrame.Row contents={!wide} dataTestId="row">
        <nav aria-label="Áreas" />
        <AppFrame.Column dataTestId="column">
          <AppFrame.Main dataTestId="content">
            <Page mounts={mounts} />
          </AppFrame.Main>
        </AppFrame.Column>
      </AppFrame.Row>
    </AppFrame>
  );
}

describe('AppFrame (web)', () => {
  it('is a fixed viewport: flex, the window\'s dynamic height, clipped', () => {
    render(<Shell wide mounts={{ count: 0 }} />);
    expect(screen.getByTestId('frame')).toHaveStyle({
      display: 'flex',
      flexDirection: 'column',
      height: '100dvh',
      overflow: 'hidden',
    });
  });

  it('keeps the row the same element across the breakpoint, so the page never remounts (FUT-5294)', () => {
    const mounts = { count: 0 };
    const { rerender } = render(<Shell wide mounts={mounts} />);
    const row = screen.getByTestId('row');
    expect(row).toHaveStyle({ display: 'flex', flexDirection: 'row', flex: '1 1 0%', minHeight: '0', position: 'relative' });
    expect(screen.getByTestId('frame')).toHaveStyle({ flexDirection: 'column' });

    rerender(<Shell wide={false} mounts={mounts} />);
    expect(screen.getByTestId('row')).toBe(row);
    expect(row).toHaveStyle({ display: 'contents' });
    expect(screen.getByTestId('frame')).toHaveStyle({ flexDirection: 'row' });

    rerender(<Shell wide mounts={mounts} />);
    expect(mounts.count).toBe(1);
  });

  it('draws the scroll region as the <main> landmark, its own stacking context at 0', () => {
    render(<Shell wide mounts={{ count: 0 }} />);
    const main = screen.getByRole('main');
    expect(main).toBe(screen.getByTestId('content'));
    expect(main).toHaveStyle({ position: 'relative', zIndex: '0', flex: '1 1 0%', minHeight: '0', overflowY: 'auto' });
  });

  it('pads the region by the gutter: 16px, and 24px from md up (jsdom applies no media query, so the rules are read)', () => {
    render(<AppFrame.Main dataTestId="gutter" />);
    const css = Array.from(document.querySelectorAll('style'))
      .map((tag) => tag.textContent ?? '')
      .join('\n')
      .replace(/\s+/g, '');
    expect(css).toContain('@media(min-width:0px){.');
    expect(css).toMatch(/@media\(min-width:900px\)\{\.[\w-]+\{padding:24px;\}\}/);
    render(<AppFrame.Main p={2} dataTestId="fixed" />);
    expect(screen.getByTestId('fixed')).toHaveStyle({ paddingTop: '16px', paddingLeft: '16px' });
  });

  it('widens the end padding to the end room, per breakpoint, and leaves the start gutter alone', () => {
    render(<AppFrame.Main endRoom="var(--app-edge-room, 0px)" dataTestId="room" />);
    const css = Array.from(document.querySelectorAll('style'))
      .map((tag) => tag.textContent ?? '')
      .join('\n')
      .replace(/\s+/g, '');
    expect(css).toMatch(/@media\(min-width:0px\)\{\.[\w-]+\{[^}]*padding-inline-end:max\(16px,var\(--app-edge-room,0px\)\);\}\}/);
    expect(css).toMatch(/@media\(min-width:900px\)\{\.[\w-]+\{[^}]*padding-inline-end:max\(24px,var\(--app-edge-room,0px\)\);\}\}/);
    render(<AppFrame.Main p={2} endRoom={40} dataTestId="px" />);
    expect(screen.getByTestId('px')).toHaveStyle({ paddingLeft: '16px' });
  });

  it('publishes no end room when it has none, 0px, and its end gutter (FUT-9273)', () => {
    render(<AppFrame.Main dataTestId="no-room" />);
    const rules = ownRules('no-room');
    expect(rules.split('@media')[0]).toContain('--app-frame-end-room:0px;');
    expect(rules).toMatch(/@media\(min-width:0px\)\{\.[\w-]+\{--app-frame-end-gutter:16px;\}\}/);
  });

  it('publishes 0px for both end vars below its first breakpoint, so a nested Main never reads the outer ones, as native gives 0 (FUT-9273)', () => {
    render(
      <AppFrame.Main endRoom={40}>
        <AppFrame.Main p={{ md: 3 }} dataTestId="nested" />
      </AppFrame.Main>,
    );
    const base = ownRules('nested').split('@media')[0];
    expect(base).toContain('--app-frame-end-room:0px;');
    expect(base).toContain('--app-frame-end-gutter:0px;');
  });

  it('pads its end by the gutter it publishes below its first breakpoint, so a bleed there stays inside (FUT-9273)', () => {
    render(<AppFrame.Main p={{ md: 3 }} endRoom={40} dataTestId="room-from-md" />);
    const base = ownRules('room-from-md').split('@media')[0];
    expect(base).toContain('--app-frame-end-gutter:2.5rem;');
    expect(base).toContain('padding-inline-end:2.5rem;');
  });

  it('writes no end rule for a breakpoint its gutter leaves unset (FUT-9273)', () => {
    render(<AppFrame.Main p={{ xs: 2, sm: undefined, lg: 4 }} endRoom={40} dataTestId="skips" />);
    const rules = ownRules('skips');
    expect(rules).toContain('--app-frame-end-gutter:max(16px,2.5rem);');
    expect(rules).toContain('--app-frame-end-gutter:max(32px,2.5rem);');
    expect(rules).not.toContain('@media(min-width:600px)');
  });

  it('publishes its end room on itself for the bands that bleed into the gutter, a number in rem', () => {
    render(<AppFrame.Main p={2} endRoom={40} dataTestId="var" />);
    const css = Array.from(document.querySelectorAll('style'))
      .map((tag) => tag.textContent ?? '')
      .join('\n')
      .replace(/\s+/g, '');
    expect(css).toContain('--app-frame-end-room:2.5rem;');
    expect(css).toContain('padding-inline-end:max(16px,2.5rem);');
    expect(css).not.toContain('max(16px,40px)');
  });

  it('keeps the plain gutter on the end edge with no end room', () => {
    render(<AppFrame.Main p={2} dataTestId="plain" />);
    expect(getComputedStyle(screen.getByTestId('plain')).paddingInlineEnd).toBe('');
    expect(screen.getByTestId('plain')).toHaveStyle({ paddingRight: '16px' });
  });

  it('hands its ref the element, for a bar that must raise it', () => {
    const ref = React.createRef<HTMLElement>();
    render(<AppFrame.Main ref={ref} as="section" dataTestId="s" />);
    expect(ref.current).toBe(screen.getByTestId('s'));
    expect(ref.current?.tagName).toBe('SECTION');
  });

  it('draws the column as a clipped flex column that takes the room', () => {
    render(<Shell wide mounts={{ count: 0 }} />);
    expect(screen.getByTestId('column')).toHaveStyle({
      display: 'flex',
      flexDirection: 'column',
      flex: '1 1 0%',
      minWidth: '0',
      minHeight: '0',
      overflow: 'hidden',
    });
  });
});

const theme = createTheme();
const look = {
  bottomInset: 'calc(3.75rem + env(safe-area-inset-bottom))',
  bottomBar: { docked: true },
  barSlots: [{ attribute: 'data-docked-nav' }, { testId: 'page-bar-slot' }],
  raisedActionSuffix: '-bar-primary',
  headerTestId: 'shell-header',
} as const;
const BAR = '& > nav, & > [data-docked-nav] nav, & > [data-testid="page-bar-slot"] nav';

describe('AppFrame.Column styles', () => {

  it('names the bottom bar wherever the column holds it, from data', () => {
    expect(barSelector(look.barSlots)).toBe(BAR);
    expect(barSelector()).toBe('& > nav');
  });

  it('publishes the bar\'s inset and stands the bar over the page at layer 2', () => {
    const styles = columnSx(theme, look);
    expect(styles['--app-bottom-inset']).toBe(look.bottomInset);
    expect(styles[BAR]).toEqual({ position: 'relative', zIndex: 2 });
  });

  it('draws the narrowest phones\' bar, raised action and header a size smaller', () => {
    const xxs = columnSx(theme, look)[appFrameXxsQuery(theme)] as Record<string, unknown>;
    expect(appFrameXxsQuery(theme)).toBe('@media (max-width:374.95px)');
    expect(xxs['--app-bottom-inset']).toBe('calc(3.25rem + env(safe-area-inset-bottom))');
    expect(xxs[BAR]).toEqual({
      height: 'calc(3.25rem + env(safe-area-inset-bottom))',
      '& svg': { fontSize: '1.25rem', width: '1.25rem', height: '1.25rem' },
    });
    const raised = BAR
      .split(', ')
      .map((nav) => `${nav} button[data-testid$="-bar-primary"]`)
      .join(', ');
    expect(xxs[raised]).toEqual({
      width: '2.75rem',
      height: '2.75rem',
      marginTop: '-0.875rem',
      '& svg': { fontSize: '1.5rem', width: '1.5rem', height: '1.5rem' },
    });
    expect(xxs['& [data-testid="shell-header"]']).toEqual({
      gap: '6px',
      paddingLeft: '12px',
      paddingRight: '12px',
      paddingTop: '8px',
      paddingBottom: '8px',
      '& > div': { gap: '6px' },
      '& > div:last-of-type': { gap: '2px' },
    });
  });

  it('folds to the 44px bar and leaves the raised action alone when compact; no bar, no inset change', () => {
    const compact = columnSx(theme, { ...look, bottomBar: { docked: true, compact: true } })[appFrameXxsQuery(theme)] as Record<string, unknown>;
    expect(compact['--app-bottom-inset']).toBe('calc(2.75rem + env(safe-area-inset-bottom))');
    expect(Object.keys(compact).some((key) => key.includes('button[data-testid'))).toBe(false);
    const none = columnSx(theme, { ...look, bottomInset: '0px', bottomBar: null, headerTestId: undefined });
    expect(none['--app-bottom-inset']).toBe('0px');
    const noneXxs = none[appFrameXxsQuery(theme)] as Record<string, unknown>;
    expect(noneXxs['--app-bottom-inset']).toBeUndefined();
    expect(Object.keys(noneXxs).some((key) => key.includes('shell-header'))).toBe(false);
  });
});

describe('spacingAt', () => {
  it('reads a breakpoint object mobile first, against MUI\'s default breakpoints', () => {
    expect(spacingAt({ xs: 2, md: 3 }, 360)).toBe(2);
    expect(spacingAt({ xs: 2, md: 3 }, 899)).toBe(2);
    expect(spacingAt({ xs: 2, md: 3 }, 900)).toBe(3);
    expect(spacingAt(1, 1280)).toBe(1);
    expect(spacingAt({ md: 3 }, 360)).toBe(0);
  });
});
