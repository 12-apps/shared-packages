// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { labelsOf } from '../../core/compose';
import { DEMO_CATALOG } from '../../__tests__/demo-catalog';

import { createRbacLabels, groupPermissions, sodCounterpart } from '../labels';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import { RoleForm } from '../role-form';
import { RoleFormDialog } from '../role-form-dialog';
import { toInviteSelection } from '../team-invite-form';

/**
 * The web half's pure logic + the role form's affordances (12-13) — the
 * package port of what the origin host's admin asserted about the roles dialog:
 * submit unlocks only with a name AND a permission, the counter reflects the
 * composed set, and SoD/owner-marker checkboxes protect the composition.
 */

describe('labels', () => {
  it('translates a permission into pt-BR action + scope', () => {
    const labels = createRbacLabels(labelsOf(DEMO_CATALOG));
    expect(labels.permissionActionLabel('titles:read:all')).toBe('Ver (todos)');
    expect(labels.permissionActionLabel('copies:move')).toBe('Movimentar');
  });

  it('falls back to the raw segment for an unknown permission', () => {
    expect(
      createRbacLabels(labelsOf(DEMO_CATALOG)).permissionActionLabel('foo:frobnicate'),
    ).toBe('frobnicate');
  });

  it('labels roles with custom names passing through', () => {
    const labels = createRbacLabels(labelsOf(DEMO_CATALOG));
    expect(labels.roleLabel('CLERK')).toBe('Atendente de balcão');
    expect(labels.roleLabel('Voluntário')).toBe('Voluntário');
  });

  it('groups the catalog by domain', () => {
    const groups = groupPermissions(DEMO_CATALOG.permissions);
    const domains = groups.map((group) => group.domain);
    expect(domains).toContain('titles');
    expect(domains).toContain('roles');
  });

  it('finds the SoD counterpart from the governance catalog', () => {
    for (const [a, b] of DEMO_CATALOG.governance.sodPairs) {
      expect(sodCounterpart(DEMO_CATALOG.governance, a)).toBe(b);
      expect(sodCounterpart(DEMO_CATALOG.governance, b)).toBe(a);
    }
  });
});

describe('toInviteSelection', () => {
  const system = ['HEAD_LIBRARIAN', 'CLERK'];
  const custom = ['Voluntário'];

  it('carries EVERY ticked role, system ones included', () => {
    expect(
      toInviteSelection('a@b.c', new Set(['CLERK', 'HEAD_LIBRARIAN', 'Voluntário']), system, custom),
    ).toEqual({ email: 'a@b.c', role: 'HEAD_LIBRARIAN', customRoles: ['CLERK', 'Voluntário'] });
  });

  it('sends no role at all for an invite to custom roles only', () => {
    expect(toInviteSelection('a@b.c', new Set(['Voluntário']), system, custom)).toEqual({
      email: 'a@b.c',
      customRoles: ['Voluntário'],
    });
  });
});

describe('RoleForm', () => {
  // The form cases assert BEHAVIOR — unlock, owner-marker lock, SoD, trim —
  // not catalog completeness (the pure label/grouping tests above cover the
  // real catalog). Mounting all ~60 permissions made the first mount the
  // slowest case in the repo and timed a loaded CI runner out at the 5s
  // default (12-13). The form renders the same affordances over any catalog,
  // so mount exactly the permissions the four cases touch.
  const SOD_PAIR = DEMO_CATALOG.governance.sodPairs[0] as [string, string];
  const OWNER_MARKER = (DEMO_CATALOG.governance.ownerPermissions ?? [])[0] as string;
  const FORM_PERMISSIONS = {
    list: DEMO_CATALOG.permissions.list.filter((permission) =>
      ['copies:read', OWNER_MARKER, ...SOD_PAIR].includes(permission),
    ),
    kind: DEMO_CATALOG.permissions.kind,
  };

  function mountForm() {
    const onSubmit = vi.fn();
    render(
      <RoleForm
        permissions={FORM_PERMISSIONS}
        governance={DEMO_CATALOG.governance}
        labels={createRbacLabels(labelsOf(DEMO_CATALOG))}
        copy={PT_BR_RBAC_WEB_COPY.roleForm}
        initial={null}
        busy={false}
        error={null}
        onSubmit={onSubmit}
        onCancel={() => undefined}
      />,
    );
    return { onSubmit };
  }

  it('unlocks submit only with a name AND at least one permission', () => {
    mountForm();
    const submit = screen.getByTestId('role-submit') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    fireEvent.change(screen.getByTestId('role-name'), {
      target: { value: 'Papel de teste' },
    });
    expect(submit.disabled).toBe(true);

    const stockRead = screen.getByTestId('perm-copies:read').querySelector('input');
    expect(stockRead).not.toBeNull();
    fireEvent.click(stockRead as HTMLInputElement);
    expect(screen.getByText('Permissões (1 selecionada)')).toBeTruthy();
    expect(submit.disabled).toBe(false);
  });

  it('keeps its own list scroller when no frame is given', () => {
    mountForm();
    const list = screen.getByTestId('role-permission-list');
    expect(globalThis.getComputedStyle(list).overflowY).toBe('auto');
    // The footer follows the list in the form's own stack.
    expect(screen.getByTestId('role-form-footer').contains(screen.getByTestId('role-submit'))).toBe(
      true,
    );
  });

  it('never lets an owner-marker permission be composed in', () => {
    mountForm();
    const ownerMarker = (DEMO_CATALOG.governance.ownerPermissions ?? [])[0];
    expect(ownerMarker).toBeDefined();
    const checkbox = screen
      .getByTestId(`perm-${ownerMarker as string}`)
      .querySelector('input') as HTMLInputElement;
    expect(checkbox.disabled).toBe(true);
  });

  it('disables the SoD counterpart once one side is selected', () => {
    mountForm();
    const [a, b] = DEMO_CATALOG.governance.sodPairs[0] as [string, string];
    const first = screen.getByTestId(`perm-${a}`).querySelector('input');
    fireEvent.click(first as HTMLInputElement);
    const counterpart = screen
      .getByTestId(`perm-${b}`)
      .querySelector('input') as HTMLInputElement;
    expect(counterpart.disabled).toBe(true);
  });

  it('submits the trimmed composition', () => {
    const { onSubmit } = mountForm();
    fireEvent.change(screen.getByTestId('role-name'), {
      target: { value: '  Voluntário  ' },
    });
    fireEvent.click(
      screen.getByTestId('perm-copies:read').querySelector('input') as HTMLInputElement,
    );
    fireEvent.click(screen.getByTestId('role-submit'));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Voluntário',
      description: null,
      permissions: ['copies:read'],
    });
  });
});

/**
 * The roles dialog has ONE scroller and its buttons pinned under it (FUT-6432).
 * The form's body is the dialog content, which scrolls; the permission list
 * inside it has no scroller of its own; Cancelar and Salvar sit in the dialog
 * actions, outside the content, so no list length pushes them off screen.
 */
describe('RoleFormDialog layout', () => {
  function mountDialog(error: string | null = null) {
    render(
      <RoleFormDialog
        open
        title="Novo papel"
        context={{
          permissions: DEMO_CATALOG.permissions,
          governance: DEMO_CATALOG.governance,
          labels: createRbacLabels(labelsOf(DEMO_CATALOG)),
          copy: PT_BR_RBAC_WEB_COPY,
        }}
        initial={null}
        template={false}
        busy={false}
        error={error}
        onClose={() => undefined}
        onSubmit={() => undefined}
      />,
    );
  }

  it('puts the list in the scrolling content and the buttons in the pinned actions', () => {
    mountDialog();
    const list = screen.getByTestId('role-permission-list');
    const content = list.closest('.MuiDialogContent-root');
    const actions = screen.getByTestId('role-submit').closest('.MuiDialogActions-root');
    expect(content).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(content?.contains(actions)).toBe(false);
    expect(actions?.contains(screen.getByTestId('role-cancel'))).toBe(true);
    // The content is the one scroller: the list inside it does not scroll.
    expect(globalThis.getComputedStyle(list).overflowY).not.toBe('auto');
  });

  it('leaves content and actions in the paper column', () => {
    mountDialog();
    const paper = document.querySelector('.MuiDialog-paper');
    for (const slot of ['.MuiDialogContent-root', '.MuiDialogActions-root']) {
      const node = document.querySelector(slot);
      expect(node?.closest('.MuiDialog-paper')).toBe(paper);
      for (let up = node?.parentElement ?? null; up !== null && up !== paper; up = up.parentElement) {
        expect(globalThis.getComputedStyle(up).display).toBe('contents');
      }
    }
  });

  it('shows a save error beside the buttons, not under the list', () => {
    mountDialog('Não foi possível salvar.');
    const actions = document.querySelector('.MuiDialogActions-root');
    expect(actions?.contains(screen.getByTestId('role-form-error'))).toBe(true);
  });
});
