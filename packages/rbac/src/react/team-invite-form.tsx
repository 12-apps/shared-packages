import { useState, type JSX } from 'react';

import { email, required } from '@12-apps/forms-core';
import { Alert } from '@12-apps/ui/data-display/Alert';
import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { MenuSelect, type SelectProps } from '@12-apps/ui/form/MenuSelect';
import {
  Fields,
  FormContainer,
  FormErrorSnackbar,
  SubmitButton,
} from '@12-apps/ui/form/total-form';
import { Box } from '@12-apps/ui/mui/Box';
import { Stack } from '@12-apps/ui/mui/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { TeamScreenCopy } from './copy';
import type { RbacLabels } from './labels';

/** The values the e-mail form holds. Strings, as the container wants. */
export interface InviteFormValues extends Record<string, string> {
  email: string;
}

/**
 * What one invite asks for: an address and the roles it grants.
 *
 * The picker is ONE checklist over every role the tenant can assign — system
 * and custom alike, as many as the inviter ticks, all of them if they want —
 * exactly like the role editor an existing member opens. Person × role × tenant
 * is N×M×J; nothing about an invite ranks one role above the others.
 *
 * The wire still carries it as `role` + `customRoles`, so an invites port that
 * predates this keeps working: `role` is the first SYSTEM role ticked (absent
 * when none was), and `customRoles` is every other role ticked, of any kind.
 * A host grants all of them, additively.
 */
export interface InviteSelection {
  email: string;
  /** The first system role ticked, or undefined when every pick is custom. */
  role?: string;
  /** Every other role ticked — system or custom. May be empty. */
  customRoles: string[];
}

/** Split a ticked set into the wire's two fields, in the screen's order. */
export function toInviteSelection(
  email: string,
  picked: ReadonlySet<string>,
  systemRoles: readonly string[],
  customRoles: readonly string[],
): InviteSelection {
  const ordered = [...systemRoles, ...customRoles].filter((name) => picked.has(name));
  const role = systemRoles.find((name) => picked.has(name));
  return {
    email,
    ...(role ? { role } : {}),
    customRoles: ordered.filter((name) => name !== role),
  };
}

/**
 * The role picker as ONE closed field that opens a list of every role, system
 * and custom, each ticked on its own. The host's words, since the two headings
 * of the checklists say nothing about a single field.
 */
export interface InviteRoleSelect {
  /** The heading over the field, and its accessible name. */
  title: string;
  /** What the field says while nothing is chosen. */
  placeholder: string;
  /** A custom role whose name is also a system role's label, told apart. */
  sameName: (name: string) => string;
}

interface InviteFormBodyProps {
  copy: TeamScreenCopy;
  labels: RbacLabels;
  systemRoles: readonly string[];
  customRoles: readonly string[];
  /**
   * The role ticked when the form opens. The inviter may add any others. '' is
   * a tenant with none to tick, warned about from the start; null is a host that
   * wants the inviter to choose, warned about only once they touch or send.
   */
  defaultRole: string | null;
  /** Absent, two checklists: the system roles, then the custom ones. */
  roleSelect?: InviteRoleSelect;
  /** Open the role list over its field, where there is no room under it. */
  listAbove?: boolean;
  onSubmit: (selection: InviteSelection) => Promise<void>;
}

/** One heading over its checkboxes. */
function RoleChecklist({
  title,
  names,
  labelFor,
  picked,
  onToggle,
}: {
  title: string;
  names: readonly string[];
  labelFor: (name: string) => string;
  picked: ReadonlySet<string>;
  onToggle: (name: string, checked: boolean) => void;
}): JSX.Element {
  return (
    <div>
      <Text variant="caption" as="p" color="secondary">
        {title}
      </Text>
      <Stack>
        {names.map((name) => (
          <Checkbox
            key={name}
            label={labelFor(name)}
            checked={picked.has(name)}
            data-testid={`invite-role-opt-${name}`}
            onChange={(_event, checked) => onToggle(name, checked)}
          />
        ))}
      </Stack>
    </div>
  );
}

/**
 * The open list: short enough to fit beside the field on a phone, cutting a row
 * in half so it shows it scrolls, and a tick on every chosen row, so the choice
 * is never told by the tint alone. The tick is silent (`/ ''`): the row already
 * announces itself as selected.
 */
const ROLE_MENU: SelectProps['MenuProps'] = {
  slotProps: { paper: { sx: { maxHeight: 294 } } },
  sx: {
    '& .MuiMenuItem-root': { minHeight: 44, whiteSpace: 'normal' },
    '& .MuiMenuItem-root.Mui-selected::after': {
      content: "'✓' / ''",
      marginLeft: 'auto',
      paddingLeft: 2,
      fontWeight: 700,
    },
  },
};

/** The same list over the field, for a sheet whose field sits near the bottom edge. */
const ROLE_MENU_ABOVE: SelectProps['MenuProps'] = {
  ...ROLE_MENU,
  anchorOrigin: { vertical: 'top', horizontal: 'left' },
  transformOrigin: { vertical: 'bottom', horizontal: 'left' },
};

/** One list has no headings, so a custom "Cashier" beside the system's must say which it is. */
function roleNamer(
  words: InviteRoleSelect,
  labels: RbacLabels,
  systemRoles: readonly string[],
  customRoles: readonly string[],
): (name: string) => string {
  const custom = new Set(customRoles);
  const taken = new Set(systemRoles.map((name) => labels.roleLabel(name)));
  return (name) => {
    if (!custom.has(name)) return labels.roleLabel(name);
    return taken.has(name) ? words.sameName(name) : name;
  };
}

/** Every role in one field: it lists what is chosen, and opens to choose more. */
function RoleSelect({
  words,
  names,
  labelFor,
  picked,
  error,
  above,
  onPick,
}: {
  words: InviteRoleSelect;
  names: readonly string[];
  labelFor: (name: string) => string;
  picked: ReadonlySet<string>;
  error: boolean;
  above: boolean;
  onPick: (names: readonly string[]) => void;
}): JSX.Element {
  const chosen = names.filter((name) => picked.has(name));
  return (
    <Stack spacing={0.75}>
      <Text variant="body" as="p" weight="medium">
        {words.title}
      </Text>
      <MenuSelect
        multiple
        displayEmpty
        aria-label={words.title}
        dataTestId="invite-role"
        options={names.map((name) => ({ value: name, label: labelFor(name) }))}
        value={chosen}
        error={error}
        renderValue={() =>
          chosen.length > 0 ? chosen.map(labelFor).join(', ') : words.placeholder
        }
        onChange={(event) => onPick(event.target.value as string[])}
        MenuProps={above ? ROLE_MENU_ABOVE : ROLE_MENU}
      />
    </Stack>
  );
}

/**
 * The ticked roles, and whether an empty set is worth a warning yet: always,
 * except on a form that opened with nothing ticked on purpose (null), which waits
 * until the inviter has touched the picker or tried to send.
 */
function useRolePick(defaultRole: string | null): {
  picked: ReadonlySet<string>;
  toggle: (name: string, checked: boolean) => void;
  replace: (names: readonly string[]) => void;
  attempt: () => void;
  warn: boolean;
} {
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(defaultRole ? [defaultRole] : []),
  );
  const [judged, setJudged] = useState(defaultRole !== null);
  const toggle = (name: string, checked: boolean): void => {
    setJudged(true);
    setPicked((prev) => {
      const next = new Set(prev);
      if (checked) next.add(name);
      else next.delete(name);
      return next;
    });
  };
  return {
    picked,
    toggle,
    replace: (names) => {
      setJudged(true);
      setPicked(new Set(names));
    },
    attempt: () => setJudged(true),
    warn: judged && picked.size === 0,
  };
}

/**
 * The form itself. Mounted under the remount key, so BOTH halves of the
 * selection — the container's fields and the role set below — are cleared by
 * the same gesture. Holding the checkbox state a level up would leave last
 * invite's roles ticked on the next one, which is the dangerous direction: the
 * address changes and the grant silently does not.
 *
 * The e-mail box is `type="email"` with `autocomplete="off"`: the address is
 * somebody else's, so the browser must not offer the inviter's own (FUT-4144).
 */
function InviteFormBody({
  copy,
  labels,
  systemRoles,
  customRoles,
  defaultRole,
  roleSelect,
  listAbove = false,
  onSubmit,
}: InviteFormBodyProps): JSX.Element {
  const { picked, toggle, replace, attempt, warn } = useRolePick(defaultRole);
  const shared = { picked, onToggle: toggle };

  return (
    // Captured, so an empty picker is judged even when the address is refused first.
    <Box onSubmitCapture={attempt}>
      <FormContainer<InviteFormValues>
        initialValues={{ email: '' }}
        schema={{
          email: [required(copy.inviteEmailRequired), email(copy.inviteEmailInvalid)],
        }}
        onSubmit={async (values) => {
          // An invite that grants nothing is refused on screen, where the warning
          // above says why — never posted and turned down by the server.
          if (picked.size === 0) return;
          await onSubmit(toInviteSelection(values.email, picked, systemRoles, customRoles));
        }}
        dataTestId="invite-form"
      >
        <Fields.TextField
          name="email"
          type="email"
          autoComplete="off"
          label={copy.inviteEmailLabel}
        />
        {roleSelect ? (
          <RoleSelect
            words={roleSelect}
            names={[...systemRoles, ...customRoles]}
            labelFor={roleNamer(roleSelect, labels, systemRoles, customRoles)}
            picked={picked}
            error={warn}
            above={listAbove}
            onPick={replace}
          />
        ) : (
          <>
            <RoleChecklist
              {...shared}
              title={copy.inviteRoleLabel}
              names={systemRoles}
              labelFor={labels.roleLabel}
            />
            {customRoles.length > 0 && (
              <RoleChecklist
                {...shared}
                title={copy.inviteCustomRolesTitle}
                names={customRoles}
                labelFor={(name) => name}
              />
            )}
          </>
        )}
        {warn && (
          <Alert variant="warning" description={copy.inviteNoRole} data-testid="invite-no-role" />
        )}
        <Text variant="caption" as="span">
          {copy.inviteHint}
        </Text>
        <SubmitButton>{copy.inviteAction}</SubmitButton>
        <FormErrorSnackbar message={copy.inviteFormError} />
      </FormContainer>
    </Box>
  );
}

/**
 * Grant access by e-mail address, at the roles the inviter picks.
 *
 * The hint under the fields is not decoration: an address WITHOUT an account
 * produces a pending invite rather than a member, and a form that did not say so
 * reads as having failed when the roster comes back unchanged.
 *
 * @param formKey Bumped by the screen after a successful submit to REMOUNT the
 * form, which is what clears it. Resetting in a handler would race the dialog's
 * close animation.
 */
export function TeamInviteForm({
  formKey,
  ...props
}: InviteFormBodyProps & { formKey: number }): JSX.Element {
  return <InviteFormBody key={formKey} {...props} />;
}
