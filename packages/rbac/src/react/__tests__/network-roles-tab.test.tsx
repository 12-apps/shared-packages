// @vitest-environment jsdom
/**
 * The network Papéis tab and its panel (FUT-8313), driven whole over a fake
 * port: the three blocks, the level choice, the in-use sentence, what is
 * disabled for whom, and what the panel says when a write does not land.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { createRbacLabels } from '../labels';
import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import type { PlanLock } from '../network-team/plan-locked-read';
import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { PT_BR_NETWORK_ROLES_COPY } from '../network-team/roles-pt-BR';
import type {
  NetworkRoleRecord,
  NetworkRolesPort,
  NetworkRolesViewer,
  NetworkRoleWriteResult,
} from '../network-team/roles-types';
import { NetworkTeamScreen } from '../network-team/screen';
import { useNetworkRolesTab } from '../network-team/use-network-roles-tab';
import { networkTeamSeed } from './network-team-fixture';

const copy = PT_BR_NETWORK_ROLES_COPY;
const PERMISSIONS = ['orders:read', 'orders:create', 'reports:read', 'billing:manage'];

const holder = (key: string, label: string, placeId: string, invite = false) => ({
  key,
  label,
  placeId,
  invite,
});

function role(partial: Partial<NetworkRoleRecord> & { id: string; label: string }): NetworkRoleRecord {
  return {
    name: partial.id,
    description: '',
    system: false,
    owner: false,
    level: 'stores',
    permissions: ['orders:read'],
    holders: [],
    ...partial,
  };
}

const ROLES: NetworkRoleRecord[] = [
  role({ id: 'owner', label: 'Proprietário', system: true, owner: true, level: 'management', permissions: '*' }),
  role({ id: 'waiter', label: 'Garçom', system: true, permissions: ['orders:read', 'orders:create'] }),
  role({ id: 'trainee', label: 'Aprendiz' }),
  role({
    id: 'sommelier',
    label: 'Sommelier',
    level: 'store',
    storeId: 'savassi',
    holders: [holder('u-tomas', 'Tomás Reis', 'savassi')],
  }),
  role({
    id: 'host',
    label: 'Recepção',
    holders: [
      holder('u-ana', 'Ana Lima', 'lourdes'),
      holder('eva@sabor.com', 'eva@sabor.com', 'pinheiros', true),
    ],
  }),
  role({ id: 'runner', label: 'Cumim', holders: [holder('ivo@sabor.com', 'ivo@sabor.com', 'savassi', true)] }),
];

const ROOT: NetworkRolesViewer = { managePlaceIds: ['net'], permissions: '*' };
const BH: NetworkRolesViewer = { managePlaceIds: ['bh'], permissions: ['orders:read'] };

const ok = async (): Promise<NetworkRoleWriteResult> => ({ ok: true });

/** A read the test answers when it chooses. */
function heldAnswer<T>() {
  const held: { answer: (value: T) => void } = { answer: () => {} };
  const promise = new Promise<T>((resolve) => {
    held.answer = resolve;
  });
  return { promise, answer: (value: T) => held.answer(value) };
}

function fakePort(viewer: NetworkRolesViewer = ROOT) {
  return {
    load: vi.fn<NetworkRolesPort['load']>(async () => ({
      places: networkTeamSeed().places,
      roles: ROLES,
      viewer,
    })),
    createRole: vi.fn<NetworkRolesPort['createRole']>(ok),
    saveRole: vi.fn<NetworkRolesPort['saveRole']>(ok),
    deleteRole: vi.fn<NetworkRolesPort['deleteRole']>(ok),
  } satisfies NetworkRolesPort;
}

const team = createMemoryNetworkTeamPort(networkTeamSeed());

function Screen(props: {
  port: NetworkRolesPort;
  notify: (message: string) => void;
  people?: typeof team;
  planLock?: PlanLock;
}): JSX.Element {
  const rolesTab = useNetworkRolesTab({
    port: props.port,
    planLock: props.planLock,
    copy,
    permissions: { list: PERMISSIONS, kind: () => 'class' },
    governance: { ownerPermissions: ['billing:manage'], sodPairs: [] },
    labels: createRbacLabels({ domains: {}, permissions: {} }),
    defaultPermissions: ['orders:read'],
    notify: props.notify,
  });
  return (
    <NetworkTeamScreen
      port={props.people ?? team}
      copy={PT_BR_NETWORK_TEAM_COPY}
      notify={props.notify}
      showPeople
      rolesTab={rolesTab}
      defaultRole="waiter"
    />
  );
}

async function mount(viewer?: NetworkRolesViewer, people?: typeof team) {
  const port = fakePort(viewer);
  const notify = vi.fn();
  render(<Screen port={port} notify={notify} people={people} />);
  fireEvent.click(await screen.findByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.roles }));
  await screen.findByTestId('network-roles-stores');
  return { port, notify };
}

async function openRole(id: string) {
  fireEvent.click(screen.getByTestId(`network-role-${id}-open`));
  return screen.findByTestId('network-role-panel');
}

async function openNew() {
  fireEvent.click(screen.getByTestId('network-team-roles-action'));
  return screen.findByTestId('network-role-panel');
}

/** The checkbox or radio inside an element that carries a test id. */
function control(testId: string): HTMLInputElement {
  const element = screen.getByTestId(testId);
  return (element.tagName === 'INPUT' ? element : element.querySelector('input')) as HTMLInputElement;
}

const submit = () => screen.getByTestId('role-submit') as HTMLButtonElement;
const nameField = () => screen.getByTestId('role-name') as HTMLInputElement;
const typeName = (value: string) => fireEvent.change(nameField(), { target: { value } });
const chooseLevel = (level: string) => fireEvent.click(screen.getByRole('radio', { name: new RegExp(level) }));

describe('network Papéis tab: the list', () => {
  it('groups the roles by level and says kind, store and counts (T-P1, R-P1)', async () => {
    await mount();
    const management = screen.getByTestId('network-roles-management');
    expect(within(management).getByText('Só a gerência tem')).toBeTruthy();
    expect(within(management).getByText('Todas as permissões · ninguém')).toBeTruthy();
    expect(within(management).getByRole('button').getAttribute('aria-label')).toBe('Ver Proprietário');
    const sommelier = screen.getByTestId('network-role-sommelier');
    expect(within(sommelier).getByText('Personalizado · Savassi')).toBeTruthy();
    expect(within(sommelier).getByText('1 permissão · 1 pessoa')).toBeTruthy();
    expect(within(sommelier).getByRole('button').getAttribute('aria-label')).toBe('Editar Sommelier');
  });

  it('lets a group manager change only the one-store roles of the group (R-P3)', async () => {
    await mount(BH);
    const label = (id: string) =>
      within(screen.getByTestId(`network-role-${id}`)).getByRole('button').getAttribute('aria-label');
    expect(label('waiter')).toBe('Ver Garçom');
    expect(label('trainee')).toBe('Ver Aprendiz');
    expect(label('sommelier')).toBe('Editar Sommelier');
  });
});

describe('network Papéis panel: who has the role', () => {
  it('starts a new role for every store with "see orders" and creates it (C-P2, C-P4)', async () => {
    const { port, notify } = await mount();
    await openNew();
    expect(screen.getByRole('radio', { name: /Todas as lojas/ }).getAttribute('aria-checked')).toBe('true');
    expect(control('perm-orders:read').checked).toBe(true);
    expect(control('perm-orders:create').checked).toBe(false);
    typeName('Supervisor');
    fireEvent.click(submit());
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(copy.notices.created));
    expect(port.createRole).toHaveBeenCalledWith({
      name: 'Supervisor',
      description: null,
      permissions: ['orders:read'],
      level: 'stores',
    });
  });

  it('reads the team again after a role write, so it offers the new role', async () => {
    const load = vi.spyOn(team, 'load');
    await mount();
    await openNew();
    typeName('Supervisor');
    const before = load.mock.calls.length;
    fireEvent.click(submit());
    await vi.waitFor(() => expect(load.mock.calls.length).toBeGreaterThan(before));
    load.mockRestore();
  });

  /** The write that gives Marina the role, in the Pessoas tab. */
  async function giveToPerson(people: typeof team, answer: 'saved' | 'lost') {
    fireEvent.click(await screen.findByTestId('network-team-person-u-marina-edit'));
    const panel = await screen.findByTestId('network-team-panel');
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Garçom' }));
    if (answer === 'lost') people.loseNextAnswer();
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    if (answer === 'lost') {
      await within(panel).findByTestId('network-team-panel-failure');
      fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    }
  }

  /** The write that invites someone with the role. */
  async function giveToInvite() {
    fireEvent.click(screen.getByTestId('network-team-invite'));
    const panel = await screen.findByTestId('network-team-panel');
    const email = within(panel).getByLabelText(PT_BR_NETWORK_TEAM_COPY.panel.email);
    fireEvent.change(email, { target: { value: 'nova@sabor.com' } });
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
  }

  const marina = holder('u-marina', 'Marina Duarte', 'savassi');
  const nova = holder('nova@sabor.com', 'nova@sabor.com', 'savassi', true);

  it.each([
    { write: 'a saved write', give: (people: typeof team) => giveToPerson(people, 'saved'), given: marina, count: '1 pessoa' },
    { write: 'a lost answer', give: (people: typeof team) => giveToPerson(people, 'lost'), given: marina, count: '1 pessoa' },
    { write: 'an invite', give: () => giveToInvite(), given: nova, count: 'ninguém' },
  ])('reads the roles again after $write in Pessoas (R-P1, C-P5, E-P1)', async ({ give, given, count }) => {
    const people = createMemoryNetworkTeamPort(networkTeamSeed());
    const { port } = await mount(undefined, people);
    const trainee = () => screen.getByTestId('network-role-trainee');
    expect(within(trainee()).getByText('1 permissão · ninguém')).toBeTruthy();
    // What the server holds once the write applies.
    const roles = ROLES.map((entry) => (entry.id === 'trainee' ? { ...entry, holders: [given] } : entry));
    port.load.mockResolvedValue({ places: networkTeamSeed().places, roles, viewer: ROOT });
    fireEvent.click(screen.getByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.people }));
    await give(people);
    await vi.waitFor(() => expect(screen.queryByTestId('network-team-panel')).toBeNull());
    fireEvent.click(await screen.findByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.roles }));
    expect(await within(trainee()).findByText(`1 permissão · ${count}`)).toBeTruthy();
    await openRole('trainee');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('network-role-delete')).toBeNull();
    chooseLevel('Só a gerência');
    expect(screen.getByTestId('role-form-error').textContent).toContain(`${given.label} usa este papel fora daí.`);
    expect(submit().disabled).toBe(true);
  });

  it('asks which store for a one-store role and sends it (C-P2)', async () => {
    const { port } = await mount();
    await openNew();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('network-role-store')).toBeNull();
    chooseLevel('Só uma loja');
    expect(screen.getByTestId('network-role-store')).toBeTruthy();
    typeName('Adega');
    fireEvent.click(submit());
    await vi.waitFor(() => expect(port.createRole).toHaveBeenCalled());
    expect(port.createRole.mock.calls[0]?.[0]).toMatchObject({ level: 'store', storeId: 'savassi' });
  });

  it('gives a group manager no level choice and only what they hold (C-P2, R-P6)', async () => {
    const { port } = await mount(BH);
    await openNew();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('network-role-level')).toBeNull();
    expect(screen.getByTestId('network-role-store')).toBeTruthy();
    expect(control('perm-orders:create').disabled).toBe(true);
    typeName('Adega');
    fireEvent.click(submit());
    await vi.waitFor(() => expect(port.createRole).toHaveBeenCalled());
    expect(port.createRole.mock.calls[0]?.[0]).toMatchObject({ level: 'store', storeId: 'savassi' });
  });
});

describe('network Papéis panel: the role in use', () => {
  it('names the person the new level would strand and blocks the save (E-P1)', async () => {
    await mount();
    await openRole('sommelier');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('role-form-error')).toBeNull();
    expect(submit().disabled).toBe(false);
    chooseLevel('Só a gerência');
    expect(screen.getByTestId('role-form-error').textContent).toContain(
      'Tomás Reis usa este papel fora daí. Troque o papel antes.',
    );
    expect(submit().disabled).toBe(true);
    chooseLevel('Todas as lojas');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- cleared by the click itself: the render is synchronous.
    expect(screen.queryByTestId('role-form-error')).toBeNull();
    expect(submit().disabled).toBe(false);
  });

  it('counts a pending invite by its e-mail, in the plural (E-P1)', async () => {
    await mount();
    await openRole('host');
    chooseLevel('Só a gerência');
    expect(screen.getByTestId('role-form-error').textContent).toContain(
      'Ana Lima, eva@sabor.com usam este papel fora daí. Troque o papel antes.',
    );
  });
});

describe('network Papéis panel: what is disabled', () => {
  it('only reads the owner, with every box ticked and disabled (R-P5)', async () => {
    await mount();
    const panel = await openRole('owner');
    expect(within(panel).getByText('O Proprietário pode tudo.')).toBeTruthy();
    expect(nameField().disabled).toBe(true);
    const boxes = [...screen.getByTestId('role-permission-list').querySelectorAll('input')];
    expect(boxes.every((box) => box.checked && box.disabled)).toBe(true);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('role-submit')).toBeNull();
    expect(screen.getByTestId('role-cancel').textContent).toBe('Fechar');
  });

  it('keeps a ready role name and level fixed and offers no delete (T-P2)', async () => {
    await mount();
    const panel = await openRole('waiter');
    expect(nameField().disabled).toBe(true);
    expect(within(panel).getByText('Papel do sistema. Todas as lojas têm.')).toBeTruthy();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('network-role-level')).toBeNull();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('network-role-delete')).toBeNull();
  });

  it('saves nothing with no permission or no name (E-P2)', async () => {
    const { port } = await mount();
    await openNew();
    fireEvent.click(submit());
    expect(screen.getByText('Dê um nome ao papel.')).toBeTruthy();
    // eslint-disable-next-line test-flakiness/no-focus-check -- the focus moves inside the submit handler, synchronously.
    expect(document.activeElement).toBe(nameField());
    fireEvent.click(control('perm-orders:read'));
    expect(submit().disabled).toBe(true);
    expect(port.createRole).not.toHaveBeenCalled();
  });

  it('offers no delete for a role only a pending invite holds (C-P5)', async () => {
    await mount();
    expect(within(screen.getByTestId('network-role-runner')).getByText('1 permissão · ninguém')).toBeTruthy();
    await openRole('runner');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('network-role-delete')).toBeNull();
  });

  it('deletes only an own role nobody has, after a confirmation (C-P5)', async () => {
    const { port, notify } = await mount();
    await openRole('sommelier');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('network-role-delete')).toBeNull();
    fireEvent.click(within(screen.getByTestId('network-role-panel')).getByRole('button', { name: /fechar|close/i }));
    await vi.waitFor(() => expect(screen.queryByTestId('network-role-panel')).toBeNull());
    await openRole('trainee');
    fireEvent.click(screen.getByTestId('network-role-delete'));
    expect(port.deleteRole).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('network-role-delete-confirm-confirm'));
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(copy.notices.deleted));
    expect(port.deleteRole).toHaveBeenCalledWith('trainee');
  });
});

describe('network Papéis panel: a write that does not land', () => {
  it('puts a taken name on the field and keeps the panel (E-P2, R-P4)', async () => {
    const { port } = await mount();
    port.createRole.mockResolvedValueOnce({
      ok: false,
      message: 'Já existe um papel com esse nome.',
      field: 'name',
    });
    await openNew();
    typeName('Garçom');
    fireEvent.click(submit());
    expect(await screen.findByText('Já existe um papel com esse nome.')).toBeTruthy();
    expect(screen.getByTestId('network-role-panel')).toBeTruthy();
  });

  it('says a refusal in the server sentence and a lost answer in its own', async () => {
    const { port, notify } = await mount();
    port.createRole.mockResolvedValueOnce({ ok: false, message: 'Seu plano não permite criar papéis.' });
    port.createRole.mockRejectedValueOnce(new Error('offline'));
    await openNew();
    typeName('Supervisor');
    fireEvent.click(submit());
    expect(await screen.findByText('Seu plano não permite criar papéis.')).toBeTruthy();
    fireEvent.click(submit());
    expect(await screen.findByText(copy.panel.lostAnswer)).toBeTruthy();
    // The lost write may have applied: the roles are read again.
    await vi.waitFor(() => expect(port.load.mock.calls.length).toBeGreaterThan(1));
    expect(notify).not.toHaveBeenCalled();
  });

  it('leaves the next panel open when a write lands after its own was closed', async () => {
    const { port, notify } = await mount();
    const answer = new EventTarget();
    port.createRole.mockReturnValueOnce(
      new Promise((resolve) => answer.addEventListener('land', () => resolve({ ok: true }))),
    );
    await openNew();
    typeName('Supervisor');
    fireEvent.click(submit());
    fireEvent.click(within(screen.getByTestId('network-role-panel')).getByRole('button', { name: /fechar|close/i }));
    await vi.waitFor(() => expect(screen.queryByTestId('network-role-panel')).toBeNull());
    await openRole('trainee');
    answer.dispatchEvent(new Event('land'));
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(copy.notices.created));
    expect(screen.getByTestId('network-role-panel')).toBeTruthy();
  });

  it('U2-R5 keeps "Tentar de novo" mounted, busy, while the roles read again, and drops it when they answer', async () => {
    const port = fakePort();
    const second = heldAnswer<Awaited<ReturnType<NetworkRolesPort['load']>>>();
    port.load.mockRejectedValueOnce(new Error('offline'));
    port.load.mockReturnValueOnce(second.promise);
    render(<Screen port={port} notify={vi.fn()} />);
    fireEvent.click(await screen.findByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.roles }));
    const failed = await screen.findByTestId('network-roles-failed');
    fireEvent.click(within(failed).getByRole('button', { name: copy.retry }));
    await vi.waitFor(() => expect(port.load).toHaveBeenCalledTimes(2));
    const retry = within(screen.getByTestId('network-roles-failed')).getByRole('button', { name: copy.retry });
    expect((retry as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(screen.queryByTestId('network-roles-loading')).toBeNull());
    second.answer({ places: networkTeamSeed().places, roles: ROLES, viewer: ROOT });
    expect(await screen.findByTestId('network-roles-stores')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('network-roles-failed')).toBeNull());
  });

  it('offers to try again when the roles do not load', async () => {
    const port = fakePort();
    port.load.mockRejectedValueOnce(new Error('offline'));
    render(<Screen port={port} notify={vi.fn()} />);
    fireEvent.click(await screen.findByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.roles }));
    const failed = await screen.findByTestId('network-roles-failed');
    fireEvent.click(within(failed).getByRole('button', { name: copy.retry }));
    expect(await screen.findByTestId('network-roles-stores')).toBeTruthy();
  });
});

describe('network Papéis tab: the root plan withholds it (FUT-8315)', () => {
  it("draws the plan's lock, not a failure, with no error report and no header action", async () => {
    const refusal = new Error('402');
    const requestUpsell = vi.fn();
    const onError = vi.fn();
    const planLock: PlanLock<string> = {
      promptOf: (error) => (error === refusal ? 'max' : null),
      requestUpsell,
    };
    const port = { ...fakePort(), onError, load: vi.fn<NetworkRolesPort['load']>(() => Promise.reject(refusal)) };
    render(<Screen port={port} notify={vi.fn()} planLock={planLock} />);
    fireEvent.click(await screen.findByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.roles }));
    const locked = await screen.findByTestId('network-roles-locked');
    expect(within(locked).getByText(copy.locked.title)).toBeTruthy();
    expect(locked.textContent).toContain(copy.locked.body);
    await waitFor(() => expect(screen.queryByTestId('network-roles-failed')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('network-team-roles-action')).toBeNull());
    expect(onError).not.toHaveBeenCalled();
    expect(requestUpsell).not.toHaveBeenCalled();
    fireEvent.click(within(locked).getByRole('button', { name: copy.locked.action }));
    expect(requestUpsell).toHaveBeenCalledExactlyOnceWith('max');
  });

  it("shows a refusal the lock does not name as the plan's as a failed read, reported", async () => {
    const onError = vi.fn();
    const planLock: PlanLock = { promptOf: () => null, requestUpsell: vi.fn() };
    const failure = new Error('500');
    const port = { ...fakePort(), onError, load: vi.fn<NetworkRolesPort['load']>(() => Promise.reject(failure)) };
    render(<Screen port={port} notify={vi.fn()} planLock={planLock} />);
    fireEvent.click(await screen.findByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.roles }));
    expect(await screen.findByTestId('network-roles-failed')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('network-roles-locked')).toBeNull());
    expect(onError).toHaveBeenCalledWith(failure, 'network-load');
  });
});

describe('FUT-9248 a lost role write reaches the host’s reporter', () => {
  it('hands the lost answer’s error to onError after the panel words it', async () => {
    const onError = vi.fn();
    const failure = new Error('offline');
    const port = { ...fakePort(), onError };
    port.createRole.mockRejectedValueOnce(failure);
    render(<Screen port={port} notify={vi.fn()} />);
    fireEvent.click(await screen.findByRole('tab', { name: PT_BR_NETWORK_TEAM_COPY.tabs.roles }));
    await screen.findByTestId('network-roles-stores');
    await openNew();
    typeName('Supervisor');
    fireEvent.click(submit());
    expect(await screen.findByText(copy.panel.lostAnswer)).toBeTruthy();
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'network-role-write');
  });
});
