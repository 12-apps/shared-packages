// @vitest-environment jsdom
/**
 * What a host may change about the invite dialog: a second way in beside the
 * e-mail, nothing ticked on opening, and one role field instead of two checklists. A host
 * that passes none of it keeps the dialog it had.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEMO_CATALOG } from '../../__tests__/demo-catalog';

import { createWebRbac } from '../create-web-rbac';
import { createRbacLabels } from '../labels';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import {
  InviteDialog,
  type InviteRoleOptions,
  type TeamInviteOptions,
} from '../team-invite-dialog';
import type { RbacTransport } from '../transport';
import type { TeamActions } from '../use-team-actions';

const labels = () => createRbacLabels({ roles: { MANAGER: 'Manager' } });

const ALTERNATIVE: TeamInviteOptions = {
  alternative: {
    choiceLabel: 'How to add',
    emailLabel: 'By e-mail',
    label: 'With a code',
    content: () => <p>the code</p>,
  },
};

const FIELD: TeamInviteOptions = {
  roleSelect: {
    title: 'What will they do?',
    placeholder: 'Choose roles',
    sameName: (name) => `${name} (yours)`,
  },
};

function draw(
  options?: TeamInviteOptions,
  opening?: InviteRoleOptions['opening'],
  custom: readonly string[] = ['Estoquista'],
  over: { system?: readonly string[]; refusal?: TeamActions['inviteRefusal'] } = {},
) {
  const invite = vi.fn(async () => {});
  const actions = {
    showForm: true,
    formKey: 0,
    inviteRefusal: over.refusal ?? null,
    toggleForm: vi.fn(),
    invite,
  } as unknown as TeamActions;
  const { unmount } = render(
    <InviteDialog
      actions={actions}
      copy={PT_BR_RBAC_WEB_COPY}
      labels={labels()}
      roles={{ system: over.system ?? ['ADMIN', 'MANAGER'], custom, opening }}
      options={options}
    />,
  );
  return { invite, unmount };
}

const email = (): HTMLInputElement =>
  screen.getByTestId('total-form-field-email') as HTMLInputElement;
const ticked = (): number => document.querySelectorAll('input[type="checkbox"]:checked').length;
const submit = (): void => void fireEvent.submit(screen.getByTestId('invite-form'));

describe('the second way in', () => {
  it('opens on the e-mail and keeps what was typed across a look at the other', () => {
    draw(ALTERNATIVE);
    expect(screen.getByTestId('invite-alternative').hidden).toBe(true);
    fireEvent.change(email(), { target: { value: 'ana@example.com' } });

    fireEvent.click(screen.getByRole('button', { name: 'With a code' }));
    expect(screen.getByTestId('invite-alternative').hidden).toBe(false);
    expect(screen.getByTestId('invite-form').closest('[hidden]')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'By e-mail' }));
    expect(screen.getByTestId('invite-form').closest('[hidden]')).toBeNull();
    expect(email().value).toBe('ana@example.com');
  });

  it('leaves a refused invite in sight while the other way is open', () => {
    draw(ALTERNATIVE, undefined, [], { refusal: { status: 409, error: 'Already here' } });
    fireEvent.click(screen.getByRole('button', { name: 'With a code' }));
    expect(screen.getByTestId('invite-error').closest('[hidden]')).toBeNull();
  });

  it('is not drawn for a host that passes none', () => {
    draw();
    expect(screen.queryAllByTestId('invite-way')).toHaveLength(0);
    expect(screen.queryAllByTestId('invite-alternative')).toHaveLength(0);
    expect(screen.getByText('Papéis personalizados')).toBeTruthy();
  });
});

describe('the role ticked on opening', () => {
  it('is the first system role when the host has not answered', () => {
    draw();
    expect(ticked()).toBe(1);
  });

  it('is the first system role for an empty answer too', () => {
    draw(undefined, '');
    expect(ticked()).toBe(1);
  });

  it('is none, warned about at once, when the tenant has no system role to tick', () => {
    draw(undefined, undefined, ['Estoquista'], { system: [] });
    expect(ticked()).toBe(0);
    expect(screen.getByTestId('invite-no-role')).toBeTruthy();
  });

  it('is none when the host answers null, warned about only once sent', async () => {
    const { invite } = draw(undefined, null);
    expect(ticked()).toBe(0);
    expect(screen.queryAllByTestId('invite-no-role')).toHaveLength(0);

    fireEvent.change(email(), { target: { value: 'ana@example.com' } });
    submit();
    await waitFor(() => {
      expect(screen.getByTestId('invite-no-role')).toBeTruthy();
      expect(invite).not.toHaveBeenCalled();
    });
  });
});

describe('the role field', () => {
  // Hidden too: while the list is open, everything behind it is.
  const field = (): HTMLElement =>
    screen.getByRole('combobox', { name: 'What will they do?', hidden: true });

  it('takes several of both kinds, lists them, and still sends them apart', async () => {
    const { invite } = draw(FIELD, null);
    expect(screen.queryAllByText('Papéis personalizados')).toHaveLength(0);
    expect(field().textContent).toBe('Choose roles');

    fireEvent.change(email(), { target: { value: 'ana@example.com' } });
    fireEvent.mouseDown(field());
    fireEvent.click(screen.getByTestId('invite-role-option-Estoquista'));
    fireEvent.click(screen.getByTestId('invite-role-option-MANAGER'));
    expect(field().textContent).toBe(`${labels().roleLabel('MANAGER')}, Estoquista`);

    submit();
    await waitFor(() =>
      expect(invite).toHaveBeenCalledWith({
        email: 'ana@example.com',
        role: 'MANAGER',
        customRoles: ['Estoquista'],
      }),
    );
  });

  it('tells a custom role from the system role it is named after', () => {
    const manager = labels().roleLabel('MANAGER');
    draw(FIELD, null, [manager]);
    fireEvent.mouseDown(field());
    expect(screen.getByTestId('invite-role-option-MANAGER').textContent).toBe(manager);
    expect(screen.getByTestId(`invite-role-option-${manager}`).textContent).toBe(
      `${manager} (yours)`,
    );
  });

  it('warns once the last role is taken off', () => {
    draw(FIELD, 'ADMIN');
    expect(screen.queryAllByTestId('invite-no-role')).toHaveLength(0);
    fireEvent.mouseDown(field());
    fireEvent.click(screen.getByTestId('invite-role-option-ADMIN'));
    expect(screen.getByTestId('invite-no-role')).toBeTruthy();
  });
});

describe('the sheet on a phone', () => {
  const onAPhone = () =>
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: true,
      media,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  const risesFromTheEdge = (): boolean =>
    getComputedStyle(screen.getByRole('dialog')).marginTop === 'auto';
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rises from the bottom edge for a host that asks', () => {
    onAPhone();
    draw({ phoneSheet: true });
    expect(risesFromTheEdge()).toBe(true);
  });

  it('grows the role list up from its field, and down where the dialog floats', () => {
    onAPhone();
    // jsdom lays nothing out: a field in mid-screen, and a list 100 px tall.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 100,
      y: 400,
      left: 100,
      top: 400,
      right: 100,
      bottom: 400,
      width: 0,
      height: 0,
      toJSON: () => ({}),
    });
    const growsFrom = (options: TeamInviteOptions): string => {
      const view = draw(options, null);
      fireEvent.mouseDown(screen.getByRole('combobox', { hidden: true }));
      const paper = screen.getByRole('listbox').closest<HTMLElement>('.MuiPopover-paper');
      const origin = paper?.style.transformOrigin ?? '';
      view.unmount();
      return origin;
    };
    expect(growsFrom({ ...FIELD, phoneSheet: true })).toBe('0px 100px');
    expect(growsFrom(FIELD)).toBe('0px 0px');
  });

  it('stays centred for a host that does not', () => {
    onAPhone();
    draw();
    expect(risesFromTheEdge()).toBe(false);
  });
});

describe('through the host’s config', () => {
  it('hands the options and the opening role to the dialog, in the host’s words', async () => {
    const answers: Record<string, unknown> = {
      '/x/permissions': { data: { permissions: ['team:manage'] } },
      '/x/team/context': {
        data: {
          customRolesByMember: [],
          assignableRoles: [],
          pendingInvites: [],
          invitesEnabled: true,
        },
      },
    };
    const roster = { data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };
    const surface = createWebRbac({
      apiBase: '/x',
      tenantSlug: 'x',
      catalog: DEMO_CATALOG,
      copy: PT_BR_RBAC_WEB_COPY,
      formatters: { date: String, dateTime: String },
      transport: {
        get: async (path: string) => answers[path] ?? roster,
      } as unknown as RbacTransport,
      defaultInviteRole: null,
      inviteOptions: { ...ALTERNATIVE, ...FIELD },
    });
    render(
      <MemoryRouter>
        <surface.TeamScreen inviteRequested onInviteRequestHandled={() => {}} />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('button', { name: 'With a code' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'What will they do?' }).textContent).toBe(
      'Choose roles',
    );
    expect(screen.getByRole('button', { name: PT_BR_RBAC_WEB_COPY.closeLabel })).toBeTruthy();
  });
});
