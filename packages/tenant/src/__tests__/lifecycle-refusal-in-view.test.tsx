// @vitest-environment jsdom
/**
 * A refused archive says why under a long form, so the panel brings the
 * sentence into view (FUT-7314): on the first refusal and again when the same
 * sentence comes back, because the person has scrolled to the button since.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { createPlatformArchive, type TenantClosingBlocker } from '../lifecycle/react';
import { HOSPITAL_PACK as copy, NAME, pin, platformConfig, query } from './lifecycle-react-fixtures';

const { ArchivePanel } = createPlatformArchive(platformConfig());

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('brings the same refusal into view each time it is answered', async () => {
  const seen: Element[] = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    seen.push(this);
  };
  const onConfirm = vi.fn<(reason: string) => Promise<void>>(async () => {
    throw new Error('not now');
  });
  render(
    <ArchivePanel
      open
      name={NAME}
      purgeDay="26/12/2026"
      purgeShortDay="26/12"
      blockers={query<readonly TenantClosingBlocker[]>([])}
      pin={pin()}
      copy={copy}
      onConfirm={onConfirm}
      onClose={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText(/«h.reasonLabel»/u), { target: { value: 'asked by phone' } });
  for (const time of [1, 2]) {
    fireEvent.click(screen.getByTestId('archive-confirm'));
    await waitFor(() => expect(seen).toHaveLength(time));
    expect(seen[time - 1]?.contains(screen.getByTestId('archive-error'))).toBe(true);
    await waitFor(() => expect(screen.getByTestId('archive-confirm')).toHaveProperty('disabled', false));
  }
  expect(onConfirm).toHaveBeenCalledTimes(2);
});
