import { act, configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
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
  /** Opens the dialog; the function it returns refuses the write. */
  open: (around: Around) => Promise<() => Promise<void>>;
}

function slowHost() {
  const waiting: (() => void)[] = [];
  const { transport } = device();
  const send = () => new Promise<{ ok: false } & typeof REFUSED>((resolve) => waiting.push(() => resolve({ ok: false, ...REFUSED })));
  const host = device({ transport: { ...transport, send } });
  const refuse = async (): Promise<void> => {
    await act(async () => waiting.shift()?.());
  };
  return { host, refuse };
}

async function openRoleEdit(around: Around) {
  const { host, refuse } = slowHost();
  mount(around(<host.TeamScreen />));
  fireEvent.click(await screen.findByTestId('team-actions-u-ana'));
  fireEvent.click(await screen.findByTestId('team-action-edit-roles'));
  await screen.findByTestId('role-edit-dialog');
  fireEvent.click(screen.getByTestId('role-opt-HEAD_LIBRARIAN'));
  return refuse;
}

async function openNewRole(around: Around) {
  const { host, refuse } = slowHost();
  mount(around(<host.RolesScreen />));
  fireEvent.click(await screen.findByRole('button', { name: PT_BR_RBAC_WEB_COPY.rolesList.newRoleAction }));
  await screen.findByTestId('role-dialog');
  const name = screen.getByTestId('role-name');
  fireEvent.change(name.matches('input') ? name : within(name).getByRole('textbox'), { target: { value: 'Caixa' } });
  fireEvent.click(screen.getByTestId('perm-copies:read'));
  return refuse;
}

async function openPanel(around: Around) {
  const waiting: ((result: NetworkTeamWriteResult) => void)[] = [];
  const write = () => new Promise<NetworkTeamWriteResult>((resolve) => waiting.push(resolve));
  const port = { ...createMemoryNetworkTeamPort(networkTeamSeed()), saveInvite: write, resendInvite: write, cancelInvite: write };
  mount(around(<NetworkTeamScreen port={port} copy={PT_BR_NETWORK_TEAM_COPY} notify={vi.fn()} showPeople defaultRole="waiter" />));
  fireEvent.click(await screen.findByTestId('network-team-invite-i-4-edit'));
  await screen.findByTestId('network-team-panel');
  fireEvent.click(screen.getByTestId(/^network-team-access-0-.+-manager$/));
  return async () => {
    await act(async () => waiting.shift()?.({ ok: false, message: REFUSED.error }));
  };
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

const LOCKED = ':disabled, [aria-disabled="true"]';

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

async function lose(target: HTMLElement): Promise<void> {
  await act(async () => target.blur());
  await holds(document.body);
}

/** Puts the focus on the dialog itself, around its buttons, where a browser may leave a lost focus. */
async function focusFrame(inside: HTMLElement): Promise<void> {
  const frame = inside.closest<HTMLElement>('[role="dialog"]');
  if (!frame) throw new Error('The button is in no dialog.');
  frame.tabIndex = -1;
  await focus(frame);
}

/** The dialog open, and what sends its write, the focus on its button or on `focused`, and leaves it waiting. */
async function start({ dialog, button, open }: Flow, around: Around, focused = button) {
  const refuse = await open(around);
  const sender = screen.getByTestId(button);
  const send = async (): Promise<void> => {
    await focus(screen.getByTestId(focused));
    fireEvent.click(sender);
    await waitFor(() => expect(sender.matches(LOCKED)).toBe(true));
  };
  const refused = async (): Promise<void> => {
    await refuse();
    await waitFor(() => expect(sender.matches(LOCKED)).toBe(false));
    expect(await screen.findByText(REFUSED.error)).toBeTruthy();
  };
  await send();
  return { sender, close: screen.getByTestId(`${dialog}-close`), send, refused };
}

/** The dialog moved the focus to its close button by itself: the sending button has it again. */
function dialogMoves(flow: Flow, around: Around): void {
  it('comes back to the button from the close button the dialog moved it to', async () => {
    const { sender, close, refused } = await start(flow, around);
    // An Enter pressed again moves nothing.
    fireEvent.keyDown(sender, { key: 'Enter' });
    await focus(close);
    await refused();
    await holds(sender);
  });

  it('comes back when the button lost the focus before the dialog moved it', async () => {
    const { sender, close, refused } = await start(flow, around);
    await lose(sender);
    await focus(close);
    await refused();
    await holds(sender);
  });

  it('comes back when the dialog moved it from its own frame', async () => {
    const { sender, close, refused } = await start(flow, around);
    await focusFrame(sender);
    await focus(close);
    await refused();
    await holds(sender);
  });

  it('comes back when the reader pressed elsewhere and the dialog moved it', async () => {
    const { sender, close, refused } = await start(flow, around);
    fireEvent.pointerDown(sender);
    await focus(close);
    await refused();
    await holds(sender);
  });
}

/** The reader went to the close button: they are left there, for that save only. */
function readerMoves(flow: Flow, around: Around): void {
  it('stays on the close button the reader went to by Tab', async () => {
    const { sender, close, refused } = await start(flow, around);
    fireEvent.keyDown(sender, { key: 'Tab', shiftKey: true });
    await focus(close);
    await refused();
    await holds(close);
  });

  it('stays on the close button the reader pressed', async () => {
    const { close, refused } = await start(flow, around);
    fireEvent.pointerDown(close.firstElementChild ?? close);
    await focus(close);
    await refused();
    await holds(close);
  });

  it('comes back on a second refusal, when the reader moved during the first save only', async () => {
    const { sender, close, send, refused } = await start(flow, around);
    fireEvent.keyDown(sender, { key: 'Tab', shiftKey: true });
    await focus(close);
    await refused();
    await holds(close);
    await send();
    await focus(close);
    await refused();
    await holds(sender);
  });
}

/** Where the focus is after a refusal, the same on the web and on a device. */
export function describeRefusedSaveFocus(around: Around = (node) => node): void {
  configure({ asyncUtilTimeout: 5_000 });

  describe.each(FLOWS)('the focus after a refusal, in $name', (flow) => {
    dialogMoves(flow, around);
    readerMoves(flow, around);
  });

  describe.each(PANEL_FLOWS)('the controls still in use, during $name', (flow) => {
    it('stays on "add access" when the reader went on to it', async () => {
      const { refused } = await start(flow, around);
      const add = screen.getByTestId('network-team-panel-add');
      await focus(add);
      await refused();
      await holds(add);
    });

    it('stays on the close button reached from "add access" with no key and no press', async () => {
      const { close, refused } = await start(flow, around);
      await focus(screen.getByTestId('network-team-panel-add'));
      await focus(close);
      await refused();
      await holds(close);
    });

    it('comes back when the dialog moved it from another button the save disabled', async () => {
      const other = flow.button === 'network-team-panel-save' ? 'network-team-panel-resend' : 'network-team-panel-save';
      const { sender, close, refused } = await start(flow, around, other);
      await focus(close);
      await refused();
      await holds(sender);
    });

    it('comes back when the dialog moved a focus "add access" lost', async () => {
      const { sender, close, refused } = await start(flow, around);
      const add = screen.getByTestId('network-team-panel-add');
      await focus(add);
      await lose(add);
      await focus(close);
      await refused();
      await holds(sender);
    });
  });
}
