// @vitest-environment jsdom
/** Where the focus is after the access panel's save is refused: the fields stay usable while it waits. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { NetworkTeamScreen } from '../network-team/screen';
import type { NetworkTeamWriteResult } from '../network-team/types';

import { networkTeamSeed } from './network-team-fixture';

const REFUSAL = 'Não foi possível salvar agora.';

/** The panel of an invite, over a server whose refusal waits for `refuse()`. */
async function openPanel(openedBy: string) {
  const waiting: ((result: NetworkTeamWriteResult) => void)[] = [];
  const write = vi.fn(() => new Promise<NetworkTeamWriteResult>((resolve) => waiting.push(resolve)));
  const port = { ...createMemoryNetworkTeamPort(networkTeamSeed()), saveInvite: write, invite: write };
  render(<NetworkTeamScreen port={port} copy={PT_BR_NETWORK_TEAM_COPY} notify={vi.fn()} showPeople defaultRole="waiter" />);
  fireEvent.click(await screen.findByTestId(openedBy));
  await screen.findByTestId('network-team-panel');
  const refuse = async (): Promise<void> => {
    expect(write).toHaveBeenCalledTimes(1);
    await act(async () => waiting.shift()?.({ ok: false, message: REFUSAL }));
    expect(await screen.findByText(REFUSAL)).toBeTruthy();
  };
  return { refuse };
}

async function moveTo(target: HTMLElement): Promise<void> {
  await act(async () => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- jsdom has no Tab; the result is awaited below.
    target.focus();
  });
  await waitFor(() => expect(document.activeElement).toBe(target));
}

async function save(): Promise<HTMLElement> {
  const button = screen.getByTestId('network-team-panel-save');
  await moveTo(button);
  fireEvent.click(button);
  return button;
}

afterEach(() => vi.restoreAllMocks());

it('stays on "add access" when the reader went there while the save waited', async () => {
  const { refuse } = await openPanel('network-team-invite-i-4-edit');
  fireEvent.click(screen.getByTestId(/^network-team-access-0-.+-manager$/));
  await save();
  const add = screen.getByTestId('network-team-panel-add');
  await moveTo(add);
  await refuse();
  await waitFor(() => expect(document.activeElement).toBe(add));
});

it('stays on the e-mail of a new invite when the reader went back to it', async () => {
  const { refuse } = await openPanel('network-team-invite');
  const email = screen.getByLabelText(PT_BR_NETWORK_TEAM_COPY.panel.email);
  fireEvent.change(email, { target: { value: 'nova@sabor.com' } });
  await save();
  await moveTo(email);
  await refuse();
  await waitFor(() => expect(document.activeElement).toBe(email));
});

it('comes back to the button when the dialog itself caught the focus the button lost', async () => {
  const { refuse } = await openPanel('network-team-invite-i-4-edit');
  fireEvent.click(screen.getByTestId(/^network-team-access-0-.+-manager$/));
  const saver = await save();
  // In a browser the page still has the focus after the button lost it; jsdom says it has not.
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  await act(async () => saver.blur());
  await waitFor(() => {
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).not.toBe(saver);
    expect(document.activeElement?.contains(saver)).toBe(true);
  });
  await refuse();
  await waitFor(() => expect(document.activeElement).toBe(saver));
});
