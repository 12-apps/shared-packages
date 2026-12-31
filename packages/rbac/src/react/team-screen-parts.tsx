'use client';

import type { JSX, ReactNode } from 'react';

import type { useServerDataViews } from '@12-apps/app-shell/react/server-data-views';
import { Alert } from '@12-apps/ui/data-display/Alert';
import { DataViewsGrid, type RowAction } from '@12-apps/ui/data-display/DataViews';
import { Button } from '@12-apps/ui/form/Button';
import { HeaderButton } from '@12-apps/ui/form/HeaderButton';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Dashboard } from '@12-apps/ui/layout/Dashboard';
import { Text } from '@12-apps/ui/typography/Text';
import { exportRows } from '@12-apps/ui/utils';

import type { RbacWebCopy } from './copy';
import type { RbacLabels } from './labels';
import { TeamActionsMenu } from './team-actions-menu';
import { TeamCard } from './team-card';
import {
  teamColumns,
  teamExportColumns,
  teamFields,
  teamSyncState,
  type TeamRow,
  type TeamExtraColumn,
} from './team-grid-config';
import type { RbacRefusal } from './transport';
import type { AddedMember, TeamActions } from './use-team-actions';

/**
 * The host's way out of a refused write, rendered inside the refusal (FUT-3137)
 * — an upgrade for a plan denial, say. Null for a refusal it does not
 * recognise. A seam rather than a dependency: this package knows nothing of
 * plans, and must stay liftable into a host that sells none.
 */
export type RefusalAction = (refusal: RbacRefusal) => ReactNode;

/**
 * The roster screen's chrome — the header controls, the banners and the
 * grid; the invite popup is `team-invite-dialog.tsx`. Split from
 * `team-screen.tsx` so that file stays inside the size gate; nothing here holds
 * state of its own.
 */

/** The header's explainer, export and invite affordance. */
export function HeaderControls({
  rows,
  labels,
  copy,
  canManage,
  pending,
  onInvite,
}: {
  rows: TeamRow[];
  labels: RbacLabels;
  copy: RbacWebCopy;
  canManage: boolean;
  /**
   * The rows are not drawn yet (the store chain's first read is out), so
   * `rows` is still empty: "Exportar" is held, or it would download an empty
   * file (FUT-8315).
   */
  pending: boolean;
  onInvite: () => void;
}): JSX.Element {
  return (
    <>
      <Dashboard.Info title={copy.teamScreen.aboutTitle} ariaLabel={copy.teamScreen.aboutTitle}>
        {copy.teamScreen.aboutBody}
      </Dashboard.Info>
      <Dashboard.Spacer />
      <Dashboard.Export
        label={copy.teamScreen.exportAction}
        disabled={pending}
        formats={[
          { id: 'csv', label: 'CSV (.csv)' },
          { id: 'json', label: 'JSON (.json)' },
        ]}
        onExport={(format) =>
          exportRows(
            format === 'json' ? 'json' : 'csv',
            rows,
            teamExportColumns(labels, copy.teamTable),
            copy.teamScreen.exportFileName,
          )
        }
      />
      {canManage && (
        <Dashboard.Action>
          <HeaderButton
            text={copy.teamScreen.inviteAction}
            icon={<Icon name="Add" size="sm" />}
            onClick={onInvite}
            dataTestId="add-admin-button"
          />
        </Dashboard.Action>
      )}
    </>
  );
}

/**
 * The live-grant confirmation (FUT-3135): who was added, and — when the server
 * named the member and the host routes a profile — the way to them, since the
 * roster's sort may have put the new row on another page.
 */
function AddedBanner({
  added,
  copy,
  onDismiss,
  onOpenMember,
}: {
  added: AddedMember;
  copy: RbacWebCopy;
  onDismiss: () => void;
  onOpenMember?: (userId: string) => void;
}): JSX.Element {
  const { userId } = added;
  return (
    <Alert
      closeLabel={copy.closeLabel}
      variant="success"
      title={copy.teamScreen.inviteAddedTitle}
      description={copy.teamScreen.inviteAddedBody(added.email)}
      closable
      onClose={onDismiss}
      data-testid="team-invite-added"
    >
      {userId && onOpenMember && (
        <Box mt={1}>
          <Button
            size="sm"
            variant="outline"
            color="success"
            onClick={() => onOpenMember(userId)}
            dataTestId="team-invite-added-open"
          >
            {copy.teamScreen.inviteAddedOpenAction}
          </Button>
        </Box>
      )}
    </Alert>
  );
}

/** The closable banners over the roster: the two invite outcomes and errors. */
export function TeamBanners({
  actions,
  copy,
  onOpenMember,
}: {
  actions: TeamActions;
  copy: RbacWebCopy;
  onOpenMember?: (userId: string) => void;
}): JSX.Element {
  return (
    <>
      {actions.added && (
        <AddedBanner
          added={actions.added}
          copy={copy}
          onDismiss={actions.dismissAdded}
          onOpenMember={onOpenMember}
        />
      )}
      {actions.resent && (
        <Alert
          closeLabel={copy.closeLabel}
          variant="success"
          title={copy.teamScreen.inviteResentTitle}
          description={copy.teamScreen.inviteResentBody(actions.resent)}
          closable
          onClose={actions.dismissResent}
          data-testid="team-invite-resent"
        />
      )}
      {actions.notice && (
        <Alert
          closeLabel={copy.closeLabel}
          variant="success"
          title={copy.teamScreen.inviteDeferredTitle}
          description={copy.teamScreen.inviteDeferredBody}
          closable
          onClose={actions.dismissNotice}
          data-testid="team-invite-notice"
        />
      )}
      {actions.error && (
        <Alert
          closeLabel={copy.closeLabel}
          variant="danger"
          title={copy.teamScreen.errorTitle}
          description={actions.error}
          closable
          onClose={() => actions.setError(null)}
          data-testid="team-error"
        />
      )}
    </>
  );
}

/** The grid itself, split out so the screen body stays inside the size gate. */
export function TeamBody(props: {
  rows: TeamRow[];
  labels: RbacLabels;
  copy: RbacWebCopy;
  systemRoles: readonly string[];
  customRoles: readonly string[];
  canManage: boolean;
  rowActions: RowAction<TeamRow>[];
  server: ReturnType<typeof useServerDataViews>;
  syncState: ReturnType<typeof teamSyncState>;
  onVisibleRowsChange: (rows: TeamRow[]) => void;
  onOpenMember?: (userId: string) => void;
  extraColumns?: readonly TeamExtraColumn[];
  /** A store in a network draws one search above both of its sections. */
  hideSearch?: boolean;
}): JSX.Element {
  const { copy, labels, canManage, rowActions } = props;
  const openProfile = props.onOpenMember
    ? (row: TeamRow): void => {
        if (row.status !== 'PENDING') props.onOpenMember?.(row.userId);
      }
    : undefined;
  return (
    <DataViewsGrid<TeamRow>
      inlineFilters
      hideSearch={props.hideSearch}
      rows={props.rows}
      columns={teamColumns(labels, copy.teamTable, props.extraColumns)}
      fields={teamFields(props.systemRoles, props.customRoles, labels, copy.teamTable)}
      syncState={props.syncState}
      getRowId={(row) => row.userId}
      onVisibleRowsChange={props.onVisibleRowsChange}
      rowActions={canManage ? rowActions : undefined}
      renderRowMenu={
        canManage
          ? (row) => (
              <TeamActionsMenu row={row} rowActions={rowActions} menuLabel={copy.menuLabel} />
            )
          : undefined
      }
      renderCard={(row, selection) => (
        <TeamCard
          row={row}
          selection={selection}
          rowActions={canManage ? rowActions : []}
          labels={labels}
          copy={copy.teamTable}
          menuLabel={copy.menuLabel}
          onOpen={openProfile}
        />
      )}
      onRowClick={openProfile}
      dataTestId="team-grid"
      testIdPrefix="team"
      server={props.server}
      emptyState={
        <Text variant="body">
          {copy.teamScreen.emptyState}
        </Text>
      }
    />
  );
}
