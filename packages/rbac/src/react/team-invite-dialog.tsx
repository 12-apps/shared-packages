'use client';

import { useState, type ComponentType, type JSX, type ReactNode } from 'react';

import { Dialog, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { ToggleGroup } from '@12-apps/ui/form/ToggleGroup';
import { Box } from '@12-apps/ui/mui/Box';
import { useTheme } from '@12-apps/ui/mui/styles';
import { useMediaQuery } from '@12-apps/ui/mui/useMediaQuery';

import type { RbacWebCopy } from './copy';
import type { RbacLabels } from './labels';
import { RefusalAlert } from './refusal-alert';
import { TeamInviteForm, type InviteRoleSelect } from './team-invite-form';
import type { RefusalAction } from './team-screen-parts';
import type { TeamActions } from './use-team-actions';

/**
 * What the invite form may hand out — ONE prop rather than three.
 *
 * Grouped because the three travel together everywhere and because the screen
 * that passes them sits on an 80-line ceiling: spreading them cost six lines of
 * its budget on plumbing that carries no decision.
 */
export interface InviteRoleOptions {
  system: readonly string[];
  custom: readonly string[];
  /**
   * The host's stated opening role. The fallback to the first system role
   * resolves HERE rather than in the screen: it is a property of this form, and
   * leaving it upstream spent two branches of the screen's complexity budget on
   * a default nothing else reads.
   */
  opening?: string | null;
}

/**
 * A second way into the team, beside the e-mail — a code to read out, say. The
 * host's own content and words; this package only draws the choice between the
 * two and keeps both mounted, so what was typed in one survives a look at the
 * other.
 */
export interface InviteAlternative {
  /** The choice's name for a screen reader. */
  choiceLabel: string;
  /** The e-mail form's own name in the choice. */
  emailLabel: string;
  /** The alternative's. */
  label: string;
  /**
   * What the alternative draws. A component, so it may hold its own state; declare
   * it once, outside any render, or it loses that state. It mounts with the dialog,
   * before anybody looks at it, so it must not fetch or create anything on mount.
   */
  content: ComponentType;
}

/** What a host may change about the invite dialog. Absent, nothing. */
export interface TeamInviteOptions {
  alternative?: InviteAlternative;
  /** One field that opens a list of roles, in place of the checklists. */
  roleSelect?: InviteRoleSelect;
  /** On a phone, the dialog rises from the bottom edge instead of floating centred. */
  phoneSheet?: boolean;
}

type InviteWay = 'email' | 'alternative';

/** The choice between the two ways in, over whichever is chosen. */
function InviteWays({
  alternative,
  children,
}: {
  alternative: InviteAlternative;
  children: ReactNode;
}): JSX.Element {
  const [way, setWay] = useState<InviteWay>('email');
  const Alternative = alternative.content;
  return (
    <>
      <Box sx={{ mb: 2 }}>
        <ToggleGroup
          variant="exclusive"
          look="segmented"
          partMinHeight={44}
          fullWidth
          aria-label={alternative.choiceLabel}
          dataTestId="invite-way"
          value={way}
          onChange={(_event, next: InviteWay | null) => {
            if (next !== null) setWay(next);
          }}
          options={[
            { value: 'email', label: alternative.emailLabel },
            { value: 'alternative', label: alternative.label },
          ]}
        />
      </Box>
      <Box hidden={way !== 'email'}>{children}</Box>
      <Box hidden={way !== 'alternative'} data-testid="invite-alternative">
        <Alternative />
      </Box>
    </>
  );
}

/** The role ticked on opening. null is an answer (nothing); a host that has not answered falls back. */
function openingRole({ opening, system }: InviteRoleOptions): string | null {
  return opening === null ? null : opening || (system[0] ?? '');
}

/** Whether the dialog is a sheet right now: the host asked, and this is a phone. */
function usePhoneSheet(options?: TeamInviteOptions): boolean {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  return phone && options?.phoneSheet === true;
}

/** The invite popup, opened from the header action. */
export function InviteDialog({
  actions,
  copy,
  labels,
  roles,
  options,
  refusalAction,
  note,
}: {
  actions: TeamActions;
  copy: RbacWebCopy;
  labels: RbacLabels;
  roles: InviteRoleOptions;
  options?: TeamInviteOptions;
  refusalAction?: RefusalAction;
  /** Said above the form: where the access counts. */
  note?: ReactNode;
}): JSX.Element {
  const sheet = usePhoneSheet(options);
  const byEmail = (
    <TeamInviteForm
      formKey={actions.formKey}
      copy={copy.teamScreen}
      labels={labels}
      systemRoles={roles.system}
      customRoles={roles.custom}
      defaultRole={openingRole(roles)}
      roleSelect={options?.roleSelect}
      listAbove={sheet}
      onSubmit={actions.invite}
    />
  );
  return (
    <Dialog
      open={actions.showForm}
      onClose={actions.toggleForm}
      variant={sheet ? 'bottom-sheet' : 'default'}
      title={copy.teamScreen.inviteDialogTitle}
      closeLabel={copy.closeLabel}
      size="sm"
      showCloseButton
      dataTestId="invite-dialog"
    >
      {actions.showForm && (
        <DialogContent>
          {/* Over the choice, so an answer that lands while the other way is open is seen. */}
          {actions.inviteRefusal && (
            <RefusalAlert
              title={copy.teamScreen.inviteFailedTitle}
              refusal={actions.inviteRefusal}
              action={refusalAction}
              testId="invite-error"
            />
          )}
          {note}
          {options?.alternative ? (
            <InviteWays alternative={options.alternative}>{byEmail}</InviteWays>
          ) : (
            byEmail
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}
