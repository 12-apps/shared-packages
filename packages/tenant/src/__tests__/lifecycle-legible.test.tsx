// @vitest-environment jsdom
/**
 * What the screens keep legible on their own (FUT-7314): the panel's close
 * button leaves the title its line when the reader's text is large and its
 * two actions still share theirs, a
 * blocker's shortcut goes under its words when both do not fit, the banner's
 * button keeps to its column, and the banner's refusal reads on the amber
 * alert by night.
 */
import { getContrastRatio } from '@12-apps/ui/tokens/color';
import { UiProvider } from '@12-apps/ui/provider';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { createClosingScreens, createPlatformArchive, type TenantClosingBlocker } from '../lifecycle/react';
import { HOSPITAL_PACK as copy, NAME, closingConfig, hostState, pin, platformConfig, query, view } from './lifecycle-react-fixtures';

/** The alert's amber over the dark page, as a browser paints it. */
const AMBER_BY_NIGHT = 'rgb(50, 33, 7)';

const { ArchivePanel } = createPlatformArchive(platformConfig());

afterEach(cleanup);

function renderPanel(): void {
  render(
    <ArchivePanel
      open
      name={NAME}
      purgeDay="26/12/2026"
      purgeShortDay="26/12"
      blockers={query<readonly TenantClosingBlocker[]>([])}
      pin={pin()}
      copy={copy}
      onConfirm={vi.fn(async () => undefined)}
      onClose={vi.fn()}
    />,
  );
}

it("keeps the close button's sides as they are when the text grows", () => {
  renderPanel();
  const style = getComputedStyle(screen.getByTestId('archive-close'));
  expect([style.paddingLeft, style.paddingRight]).toEqual(['10px', '10px']);
});

it("keeps the sides of the panel's two actions as they are when the text grows, so both share a line", () => {
  renderPanel();
  const sides = ['archive-confirm', 'archive-back'].map((id) => {
    const { paddingLeft, paddingRight } = getComputedStyle(screen.getByTestId(id));
    return [paddingLeft, paddingRight];
  });
  // The outline one draws a border of a pixel a side.
  expect(sides).toEqual([['16px', '16px'], ['15px', '15px']]);
});

it("puts a blocker's shortcut under its words, whole, when both do not fit", () => {
  const blockers = [{ kind: 'admissions', count: 2, path: 'admissions' }];
  const { ClosePage } = createClosingScreens(closingConfig(hostState({ view: query(view({ blockers })) }), vi.fn()));
  render(<ClosePage slug="north" copy={copy} />);
  const row = screen.getByTestId('close-blocker-admissions');
  expect(getComputedStyle(row).flexWrap).toBe('wrap');
  // The words start at their longest one, so the shortcut leaves the line only when that no longer fits.
  const words = getComputedStyle(row.firstElementChild!);
  expect([words.flexBasis, words.flexGrow, words.minWidth]).toEqual(['min-content', '1', '96px']);
  const go = getComputedStyle(screen.getByTestId('close-blocker-admissions-go'));
  expect([go.paddingLeft, go.paddingRight]).toEqual(['5px', '5px']);
});

it("holds the banner's button to its column when the text is large", () => {
  const closing = query({ status: 'WINDING_DOWN', requestedAt: '2026-11-26T12:00:00Z', purgeAt: '2026-12-26T12:00:00Z' });
  const { ClosingBanner } = createClosingScreens(closingConfig(hostState({ state: closing }), vi.fn()));
  render(<ClosingBanner slug="north" copy={copy} />);
  // Stretched by a holder with no floor of its own, the button never passes the column the alert would then cut.
  const holder = getComputedStyle(screen.getByTestId('closing-banner-reopen').parentElement!);
  expect([holder.display, holder.flexDirection, holder.alignItems, holder.flexShrink]).toEqual(['flex', 'column', '', '1']);
  expect(Number.parseFloat(holder.minWidth)).toBe(0);
});

it("draws the banner's refusal in an ink that reads on the amber by night", async () => {
  const { ClosingBanner } = createClosingScreens(
    closingConfig(
      hostState({
        state: query({ status: 'WINDING_DOWN', requestedAt: '2026-11-26T12:00:00Z', purgeAt: '2026-12-26T12:00:00Z' }),
        reopenRun: vi.fn(async () => Promise.reject(new Error('not now'))),
      }),
      vi.fn(),
    ),
  );
  render(
    <UiProvider theme={{ mode: 'dark' }}>
      <ClosingBanner slug="north" copy={copy} />
    </UiProvider>,
  );
  fireEvent.click(screen.getByTestId('closing-banner-reopen'));
  const { color } = getComputedStyle(await screen.findByText('not now'));
  expect(getContrastRatio(color, AMBER_BY_NIGHT)).toBeGreaterThanOrEqual(4.5);
});
