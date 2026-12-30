import { act, configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { NetworkTeamScreen } from '../network-team/screen';
import type { NetworkTeamWriteResult } from '../network-team/types';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';

import { device, mount as mountBare, REFUSED } from './device-fixture.native';
import { networkTeamSeed } from './network-team-fixture';

/** What the lane's app adds around a screen: the web's screens keep their search in a router. */
let around: (node: ReactNode) => ReactNode = (node) => node;
const mount = (node: ReactNode) => mountBare(around(node));

/** One dialog that writes, opened and ready to send. */
interface Flow {
  name: string;
  dialog: string;
  button: string;
  /** Opens the dialog; the function it returns refuses the write. */
  open: () => Promise<() => Promise<void>>;
}

function slowHost() {
  const waiting: (() => void)[] = [];
  const { transport } = device();
  const send = () => new Promise<{ ok: false } & typeof REFUSED>((resolve) => waiting.push(() => resolve({ ok: false, ...REFUSED })));
  const host = device({ transport: { ...transport, send } });
  return { host, refuse: () => act(async () => waiting.shift()?.()) };
}

async function openRoleEdit() {
  const { host, refuse } = slowHost();
  mount(<host.TeamScreen />);
  fireEvent.click(await screen.findByTestId('team-actions-u-ana'));
  fireEvent.click(await screen.findByTestId('team-action-edit-roles'));
  await screen.findByTestId('role-edit-dialog');
  fireEvent.click(screen.getByTestId('role-opt-HEAD_LIBRARIAN'));
  return refuse;
}

async function openNewRole() {
  const { host, refuse } = slowHost();
  mount(<host.RolesScreen />);
  fireEvent.click(await screen.findByRole('button', { name: PT_BR_RBAC_WEB_COPY.rolesList.newRoleAction }));
  await screen.findByTestId('role-dialog');
  const name = screen.getByTestId('role-name');
  fireEvent.change(name.matches('input') ? name : within(name).getByRole('textbox'), { target: { value: 'Caixa' } });
  fireEvent.click(screen.getByTestId('perm-copies:read'));
  return refuse;
}

async function openPanel() {
  const waiting: ((result: NetworkTeamWriteResult) => void)[] = [];
  const write = () => new Promise<NetworkTeamWriteResult>((resolve) => waiting.push(resolve));
  const port = { ...createMemoryNetworkTeamPort(networkTeamSeed()), saveInvite: write, resendInvite: write, cancelInvite: write };
  mount(<NetworkTeamScreen port={port} copy={PT_BR_NETWORK_TEAM_COPY} notify={vi.fn()} showPeople defaultRole="waiter" />);
  fireEvent.click(await screen.findByTestId('network-team-invite-i-4-edit'));
  await screen.findByTestId('network-team-panel');
  fireEvent.click(screen.getByTestId(/^network-team-access-0-.+-manager$/));
  return () => act(async () => waiting.shift()?.({ ok: false, message: REFUSED.error }));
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

async function focus(element: HTMLElement): Promise<void> {
  await act(async () => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- jsdom moves no focus by itself; the result is awaited below.
    element.focus();
  });
  await waitFor(() => expect(document.activeElement).toBe(element));
}

/** The dialog open, its write sent from the focused button and still waiting. */
async function sendFrom({ dialog, button, open }: Flow) {
  const refuse = await open();
  const sender = screen.getByTestId(button);
  await focus(sender);
  fireEvent.click(sender);
  await waitFor(() => expect(sender.matches(':disabled, [aria-disabled="true"]')).toBe(true));
  const refused = async (): Promise<void> => {
    await refuse();
    await waitFor(() => expect(sender.matches(':disabled, [aria-disabled="true"]')).toBe(false));
    expect(await screen.findByText(REFUSED.error)).toBeTruthy();
  };
  return { sender, close: screen.getByTestId(`${dialog}-close`), refused };
}

/** Where the focus is after a refusal, the same on the web and on a device. */
export function describeRefusedSaveFocus(app = around): void {
  around = app;
  configure({ asyncUtilTimeout: 5_000 });

  describe.each(FLOWS)('the focus after a refusal, in $name', (flow) => {
    it('comes back to the button from the close button the dialog moved it to', async () => {
      const { sender, close, refused } = await sendFrom(flow);
      // An Enter pressed again moves nothing.
      fireEvent.keyDown(sender, { key: 'Enter' });
      await focus(close);
      await refused();
      expect(document.activeElement).toBe(sender);
    });

    it('stays on the close button the reader went to by Tab', async () => {
      const { sender, close, refused } = await sendFrom(flow);
      fireEvent.keyDown(sender, { key: 'Tab', shiftKey: true });
      await focus(close);
      await refused();
      expect(document.activeElement).toBe(close);
    });

    it('stays on the close button the reader pressed', async () => {
      const { close, refused } = await sendFrom(flow);
      fireEvent.pointerDown(close.firstElementChild ?? close);
      await focus(close);
      await refused();
      expect(document.activeElement).toBe(close);
    });

    it('comes back when the reader pressed elsewhere and the dialog moved it', async () => {
      const { sender, close, refused } = await sendFrom(flow);
      fireEvent.pointerDown(sender);
      await focus(close);
      await refused();
      expect(document.activeElement).toBe(sender);
    });
  });

  it.each(PANEL_FLOWS)('stays on "add access" when the reader went on to it during $name', async (flow) => {
    const { refused } = await sendFrom(flow);
    const add = screen.getByTestId('network-team-panel-add');
    await focus(add);
    await refused();
    expect(document.activeElement).toBe(add);
  });
}
