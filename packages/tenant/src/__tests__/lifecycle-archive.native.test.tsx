/**
 * The archive card and its confirmation on a device (FUT-7314): the same
 * factory under the `react-native` condition, drawn by `@12-apps/ui`'s native
 * renderers. What a browser says with an element (a heading) is said here with
 * a role, and the act runs the same: PIN, then the trimmed reason.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPlatformArchive, type TenantClosingBlocker } from '../lifecycle/react/index.native';
import { HOSPITAL_PACK as copy, NAME, pin, platformConfig, query } from './lifecycle-react-fixtures';

afterEach(cleanup);

const PURGE = '26/12/2026';

function panel(blockers: readonly TenantClosingBlocker[], onConfirm: (reason: string) => Promise<void>) {
  const { ArchivePanel } = createPlatformArchive(platformConfig());
  const thePin = pin();
  const onClose = vi.fn();
  render(
    <ArchivePanel
      open
      name={NAME}
      purgeDay={PURGE}
      purgeShortDay="26/12"
      blockers={query(blockers)}
      pin={thePin}
      copy={copy}
      onConfirm={onConfirm}
      onClose={onClose}
    />,
  );
  return { onClose, thePin };
}

function typeReason(value: string): void {
  const node = screen.getByTestId('archive-reason');
  const field = node instanceof HTMLTextAreaElement ? node : node.querySelector('textarea');
  if (field === null) throw new Error('no reason field');
  fireEvent.change(field, { target: { value } });
}

describe('the archive confirmation on a device', () => {
  it('confirms the PIN, sends the trimmed reason and closes', async () => {
    const onConfirm = vi.fn<(reason: string) => Promise<void>>(async () => undefined);
    const { onClose, thePin } = panel([], onConfirm);
    typeReason('  asked by phone ');
    fireEvent.click(screen.getByTestId('archive-confirm'));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(thePin.confirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith('asked by phone');
  });

  it('keeps the refusal inside the panel, which stays open', async () => {
    const { onClose } = panel([], async () => {
      throw new Error('not now');
    });
    typeReason('asked by phone');
    fireEvent.click(screen.getByTestId('archive-confirm'));
    expect((await screen.findByTestId('archive-error')).textContent).toContain('not now');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('names its sections as headings, and says each sentence once', () => {
    panel([{ kind: 'admissions', count: 2 }], async () => undefined);
    expect(screen.getByRole('heading', { level: 3, name: '«h.platformPendingTitle»' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: '«h.platformAfterTitle»' })).toBeTruthy();
    expect(screen.getAllByText('«h.blocker(admissions|2)»')).toHaveLength(1);
    expect(screen.getAllByText('«h.missing(1)»')).toHaveLength(1);
  });
});

describe('the archive card on a device', () => {
  const card = (status: string) => {
    const { ArchiveCard } = createPlatformArchive(platformConfig());
    const onArchive = vi.fn();
    const onRestore = vi.fn();
    render(
      <ArchiveCard
        status={status}
        archived={status === 'WINDING_DOWN' ? { day: '26/11/2026', actor: 'Ana', byPlatform: true, reason: 'asked' } : null}
        blockers={query<readonly TenantClosingBlocker[]>([])}
        purgeDay={PURGE}
        canArchive
        canRestore
        onArchive={onArchive}
        onRestore={onRestore}
        copy={copy}
      />,
    );
    return { onArchive, onRestore };
  };

  it('open: offers the archive', () => {
    const { onArchive } = card('OPEN');
    fireEvent.click(screen.getByTestId('archive-open'));
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it('archived: says who and until when, and offers the restore', () => {
    const { onRestore } = card('WINDING_DOWN');
    expect(screen.getByTestId('archive-archived').textContent).toContain('26/11/2026');
    expect(screen.getByTestId('archive-purge').textContent).toContain(PURGE);
    fireEvent.click(screen.getByTestId('archive-restore'));
    expect(onRestore).toHaveBeenCalledTimes(1);
  });
});

it.each([
  ['a fact', [], 'icon-MailOutline'],
  ['nothing pending', [], 'icon-CheckCircleOutline'],
  ['a blocker', [{ kind: 'admissions', count: 2 }], 'icon-InfoOutlined'],
])('keeps the icon of %s at its size beside a long text', (_row, blockers, icon) => {
  panel(blockers, async () => undefined);
  expect(getComputedStyle(screen.getByTestId(icon).parentElement!).flexShrink).toBe('0');
});
