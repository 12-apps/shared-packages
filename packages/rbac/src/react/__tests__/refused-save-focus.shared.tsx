import { act, configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { NetworkTeamScreen } from '../network-team/screen';
import type { NetworkTeamWriteResult } from '../network-team/types';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';

import { device, mount, REFUSED } from './device-fixture.native';
import { networkTeamSeed } from './network-team-fixture';

/** What the lane's app adds around a screen: the web's screens keep their search in a router. */
type Around = (node: ReactNode) => ReactNode;

/** One dialog that writes, opened and ready to send. */
interface Flow {
  name: string;
  dialog: string;
  button: string;
  /** Opens the dialog, over a server that waits for `refuse`. */
  open: (around: Around) => Promise<{ refuse: () => Promise<void>; /** How many writes left. */ sent: () => number }>;
}

function slowHost() {
  const waiting: (() => void)[] = [];
  const { transport } = device();
  const send = vi.fn(
    () => new Promise<{ ok: false } & typeof REFUSED>((resolve) => waiting.push(() => resolve({ ok: false, ...REFUSED }))),
  );
  const host = device({ transport: { ...transport, send } });
  const refuse = async (): Promise<void> => {
    await act(async () => waiting.shift()?.());
  };
  return { host, server: { refuse, sent: () => send.mock.calls.length } };
}

async function openRoleEdit(around: Around) {
  const { host, server } = slowHost();
  mount(around(<host.TeamScreen />));
  fireEvent.click(await screen.findByTestId('team-actions-u-ana'));
  fireEvent.click(await screen.findByTestId('team-action-edit-roles'));
  await screen.findByTestId('role-edit-dialog');
  fireEvent.click(screen.getByTestId('role-opt-HEAD_LIBRARIAN'));
  return server;
}

async function openNewRole(around: Around) {
  const { host, server } = slowHost();
  mount(around(<host.RolesScreen />));
  fireEvent.click(await screen.findByRole('button', { name: PT_BR_RBAC_WEB_COPY.rolesList.newRoleAction }));
  await screen.findByTestId('role-dialog');
  const name = screen.getByTestId('role-name');
  fireEvent.change(name.matches('input') ? name : within(name).getByRole('textbox'), { target: { value: 'Caixa' } });
  fireEvent.click(screen.getByTestId('perm-copies:read'));
  return server;
}

async function openPanel(around: Around) {
  const waiting: ((result: NetworkTeamWriteResult) => void)[] = [];
  const write = vi.fn(() => new Promise<NetworkTeamWriteResult>((resolve) => waiting.push(resolve)));
  const port = { ...createMemoryNetworkTeamPort(networkTeamSeed()), saveInvite: write, resendInvite: write, cancelInvite: write };
  mount(around(<NetworkTeamScreen port={port} copy={PT_BR_NETWORK_TEAM_COPY} notify={vi.fn()} showPeople defaultRole="waiter" />));
  fireEvent.click(await screen.findByTestId('network-team-invite-i-4-edit'));
  await screen.findByTestId('network-team-panel');
  fireEvent.click(screen.getByTestId(/^network-team-access-0-.+-manager$/));
  const refuse = async (): Promise<void> => {
    await act(async () => waiting.shift()?.({ ok: false, message: REFUSED.error }));
  };
  return { refuse, sent: () => write.mock.calls.length };
}

const PANEL_FLOWS: Flow[] = ['save', 'resend', 'cancel-invite'].map((action) => ({
  name: `the access panel's ${action}`,
  dialog: 'network-team-panel',
  button: `network-team-panel-${action}`,
  open: openPanel,
}));
const FLOWS: Flow[] = [
  { name: 'the role edit', dialog: 'role-edit-dialog', button: 'role-edit-save', open: openRoleEdit },
  { name: 'the new role', dialog: 'role-dialog', button: 'role-submit', open: openNewRole },
  ...PANEL_FLOWS,
];

/** The packs' words for the five buttons. */
const WORDS = new RegExp(
  `^(?:${[
    PT_BR_RBAC_WEB_COPY.teamRoleDialog.saveAction,
    PT_BR_RBAC_WEB_COPY.roleForm.createAction,
    PT_BR_NETWORK_TEAM_COPY.panel.save,
    PT_BR_NETWORK_TEAM_COPY.panel.resend,
    PT_BR_NETWORK_TEAM_COPY.panel.cancelInvite,
  ].join('|')})$`,
);

async function holds(target: Element): Promise<void> {
  await waitFor(() => expect(document.activeElement).toBe(target));
}

async function focus(target: HTMLElement): Promise<void> {
  await act(async () => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- jsdom moves no focus by itself; the result is awaited below.
    target.focus();
  });
  await holds(target);
}

/** Goes back from the button that has the focus with Shift+Tab, as a reader does, until `target` has it. */
async function tabBackTo(target: HTMLElement): Promise<void> {
  const user = userEvent.setup();
  for (let presses = 0; presses < 40 && document.activeElement !== target; presses += 1) {
    await user.tab({ shift: true });
  }
  await holds(target);
}

/** A browser takes the focus from a `disabled` button, and jsdom does not: hence the attribute. */
const keepsFocus = (button: HTMLElement): boolean => !button.matches(':disabled');

const waits = (button: HTMLElement): boolean => button.getAttribute('aria-disabled') === 'true';

/** The dialog open, and what sends its write from the button that has the focus and leaves it waiting. */
async function start({ dialog, button, open }: Flow, around: Around) {
  const { refuse, sent } = await open(around);
  const sender = screen.getByTestId(button);
  const send = async (): Promise<void> => {
    await focus(sender);
    fireEvent.click(sender);
    await waitFor(() => expect(waits(sender)).toBe(true));
  };
  const refused = async (): Promise<void> => {
    await refuse();
    await waitFor(() => expect(waits(sender)).toBe(false));
    expect(await screen.findByText(REFUSED.error)).toBeTruthy();
  };
  await send();
  return { sender, close: screen.getByTestId(`${dialog}-close`), send, refused, sent };
}

/** Where the focus is after a refusal, the same on the web and on a device's build in a browser. */
export function describeRefusedSaveFocus(around: Around = (node) => node): void {
  configure({ asyncUtilTimeout: 5_000 });

  describe.each(FLOWS)('the focus after a refusal, in $name', (flow) => {
    it('never leaves the button that sent it, which sends once however often it is pressed', async () => {
      const { sender, refused, sent } = await start(flow, around);
      expect(keepsFocus(sender)).toBe(true);
      fireEvent.click(sender);
      expect(sent()).toBe(1);
      await refused();
      expect(keepsFocus(sender)).toBe(true);
      await holds(sender);
    });

    it('is still on the button after a second refusal', async () => {
      const { sender, send, refused, sent } = await start(flow, around);
      await refused();
      await send();
      expect(keepsFocus(sender)).toBe(true);
      await refused();
      await holds(sender);
      expect(sent()).toBe(2);
    });

    it('stays on the close button the reader went to by Tab', async () => {
      const { sender, close, refused } = await start(flow, around);
      await holds(sender);
      await tabBackTo(close);
      await refused();
      await holds(close);
    });

    it('stays on the close button, reached with no key and no press', async () => {
      const { close, refused } = await start(flow, around);
      await focus(close);
      await refused();
      await holds(close);
    });
  });

  it.each(PANEL_FLOWS)('stays on "add access" when the reader went on to it during $name', async (flow) => {
    const { refused } = await start(flow, around);
    const add = screen.getByTestId('network-team-panel-add');
    await focus(add);
    await refused();
    await holds(add);
  });

  it.each(FLOWS)('is named in Portuguese alone while it waits, in $name', async (flow) => {
    const { sender } = await start(flow, around);
    expect(sender.getAttribute('aria-label') ?? sender.textContent).toMatch(WORDS);
    // The web's spinner has no name of its own; a device's takes the button's.
    expect(within(sender).getByRole('progressbar').getAttribute('aria-label') ?? sender.textContent).toMatch(WORDS);
  });

  it.each(PANEL_FLOWS)('only the pressed button turns during $name', async (flow) => {
    await start(flow, around);
    const turning = PANEL_FLOWS.filter(({ button }) => screen.getByTestId(button).getAttribute('aria-busy') === 'true');
    expect(turning.map(({ button }) => button)).toEqual([flow.button]);
  });
}
