// @vitest-environment jsdom
/**
 * What the screens keep legible on their own (FUT-7314): the panel's close
 * button leaves the title its line when the reader's text is large, and the
 * banner's refusal reads on the amber alert by night.
 */
import { getContrastRatio } from '@12-apps/ui/tokens/color';
import { UiProvider } from '@12-apps/ui/provider';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { createClosingScreens, createPlatformArchive, type TenantClosingBlocker } from '../lifecycle/react';
import { HOSPITAL_PACK as copy, NAME, closingConfig, hostState, pin, platformConfig, query } from './lifecycle-react-fixtures';

/** The alert's amber over the dark page, as a browser paints it. */
const AMBER_BY_NIGHT = 'rgb(50, 33, 7)';

const { ArchivePanel } = createPlatformArchive(platformConfig());

afterEach(cleanup);

it("keeps the close button's sides as they are when the text grows", () => {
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
  const style = getComputedStyle(screen.getByTestId('archive-close'));
  expect([style.paddingLeft, style.paddingRight]).toEqual(['10px', '10px']);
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
