'use client';

import { useEffect, useState, type JSX, type ReactNode } from 'react';

import { EmptyState } from '@12-apps/ui/data-display/EmptyState';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Dashboard } from '@12-apps/ui/layout/Dashboard';
import { Tabs } from '@12-apps/ui/navigation/Tabs';

import { AccessPanel } from './access-panel';
import type { NetworkTeamCopy } from './copy';
import type { RowWords } from './people-rows';
import { PeopleTab, type NetworkTeamView } from './people-tab';
import type { RosterFilter } from './roster';
import type { NetworkTeamPanelTarget } from './use-access-draft';
import { usePlanLockedRead, type PlanLock, type PlanLockedData } from './plan-locked-read';
import type { NetworkTeamPort, NetworkTeamSnapshot } from './types';

/**
 * Equipe da rede (contract T-Q1, R-Q13): the title, the tab row, the button
 * that follows the tab, and the Pessoas tab with its panel. The Papéis tab is
 * the host's slot ({@link NetworkTeamRolesTab}); Auditoria comes later.
 */

/** The Papéis tab, built elsewhere (FUT-8313) and handed in by the host. */
export interface NetworkTeamRolesTab {
  /** The tab's body. */
  content: ReactNode;
  /** The button at the title's right while the tab is open: "Novo papel". */
  action?: { label: string; onClick: () => void };
  /** Counts the role writes; on each one the team is read again, so Pessoas has the new roles. */
  changes?: number;
  /** Called after each write in Pessoas, lost answers included, so the roles are read again. */
  onPeopleChange?: () => void;
}

export interface NetworkTeamScreenProps {
  port: NetworkTeamPort;
  copy: NetworkTeamCopy;
  /** The host's short floating message after an act (contract E-S1). */
  notify: (message: string) => void;
  /**
   * Whether the viewer reads the team (`team:read` at the network or a place
   * of it, R-Q13). The host resolves it; the package never reads a role.
   */
  showPeople: boolean;
  /** The Papéis tab, only for who holds `roles:manage` there (R-Q13). */
  rolesTab?: NetworkTeamRolesTab;
  /**
   * The role a new access ticks when the viewer may give it ("Garçom", C-Q5),
   * by its key; null ticks nothing.
   */
  defaultRole: string | null;
  /**
   * The root plan's refusal of the read (FUT-8315). Told apart, it draws the
   * locked state under the same title, whose one action offers the plan on a
   * tap. Absent, every refused read is a failed one, with its retry.
   */
  planLock?: PlanLock;
}

type TabId = 'people' | 'roles';

interface TabItem {
  id: TabId;
  label: string;
  content: ReactNode;
}

interface Opened {
  target: NetworkTeamPanelTarget;
  /** A new key per opening, so the panel starts from the row it opened on. */
  key: number;
}

function canInvite(snapshot: NetworkTeamSnapshot): boolean {
  return snapshot.viewer.managePlaceIds.length > 0 && snapshot.viewer.grantableRoles.length > 0;
}

/**
 * The opened row as the last read has it: after a lost answer the list is read
 * again, and a retry diffs against what the server now holds. A person or an
 * invite the read no longer has is gone (a lost "Cancelar convite" that did
 * cancel), so there is no row to open: null, and the panel closes (FUT-8315).
 */
function freshTarget(target: NetworkTeamPanelTarget, snapshot: NetworkTeamSnapshot): NetworkTeamPanelTarget | null {
  if (target.kind === 'person') {
    const person = snapshot.people.find((candidate) => candidate.userId === target.person.userId);
    return person ? { kind: 'person', person } : null;
  }
  if (target.kind === 'invite') {
    const invite = snapshot.invites.find((candidate) => candidate.id === target.invite.id);
    return invite ? { kind: 'invite', invite } : null;
  }
  return target;
}

/** Closes the panel once a read no longer has the row it was opened on. */
function useCloseOnGone(
  opened: Opened | null,
  data: PlanLockedData<NetworkTeamSnapshot | null>,
  close: () => void,
): void {
  const gone =
    opened !== null &&
    data.status === 'ready' &&
    (data.snapshot === null || freshTarget(opened.target, data.snapshot) === null);
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);
}

function PeopleBody(props: {
  data: PlanLockedData<NetworkTeamSnapshot | null>;
  copy: NetworkTeamCopy;
  retry: () => void;
  retrying: boolean;
  render: (snapshot: NetworkTeamSnapshot, words: RowWords) => ReactNode;
}): JSX.Element {
  const { data, copy } = props;
  if (data.status === 'loading' && !props.retrying) {
    return <LoadingState message={copy.loading} dataTestId="network-team-loading" />;
  }
  if (data.status === 'failed' || data.status === 'loading') {
    return (
      <ErrorState
        message={copy.loadFailed}
        retryLabel={copy.retry}
        onRetry={props.retry}
        retrying={props.retrying}
        dataTestId="network-team-failed"
      />
    );
  }
  if (data.status === 'locked') {
    return (
      <EmptyState
        variant="action"
        title={copy.locked.title}
        description={copy.locked.body}
        primaryAction={{ label: copy.locked.action, onClick: data.upsell }}
        dataTestId="network-team-locked"
      />
    );
  }
  // A place in no network: a final answer, said under the same title, with nothing to retry.
  if (data.snapshot === null) {
    return <EmptyState title={copy.noNetwork} dataTestId="network-team-no-network" />;
  }
  const words: RowWords = {
    copy,
    tree: data.tree,
    roles: data.snapshot.roles,
    editable: canInvite(data.snapshot),
  };
  return <>{props.render(data.snapshot, words)}</>;
}

function useScreenState() {
  const [tab, setTab] = useState<TabId>('people');
  const [filter, setFilter] = useState<RosterFilter>({ search: '', placeId: null });
  const [view, setView] = useState<NetworkTeamView>('person');
  const [opened, setOpened] = useState<Opened | null>(null);
  const open = (target: NetworkTeamPanelTarget): void =>
    setOpened((current) => ({ target, key: (current?.key ?? 0) + 1 }));
  return { tab, setTab, filter, setFilter, view, setView, opened, open, close: () => setOpened(null) };
}

/**
 * The title and the button that follows the tab (T-Q1). A `Button`, not a
 * `HeaderButton`: the prototype keeps the action worded on a phone, never icon-only.
 */
/**
 * The header, called as a function rather than mounted as a component: the
 * Dashboard places its children by their own type, so a wrapper component
 * around `Dashboard.Header` would land under the body instead of on top.
 */
function screenHeader(props: {
  copy: NetworkTeamCopy;
  onInvite: (() => void) | null;
  roleAction: NetworkTeamRolesTab['action'];
}): JSX.Element {
  const { copy, onInvite, roleAction } = props;
  return (
    <Dashboard.Header title={copy.title}>
      <Dashboard.Spacer />
      {onInvite && (
        <Dashboard.Action>
          <Button icon={<Icon name="Add" />} onClick={onInvite} dataTestId="network-team-invite">
            {copy.inviteAction}
          </Button>
        </Dashboard.Action>
      )}
      {roleAction && (
        <Dashboard.Action>
          <Button icon={<Icon name="Add" />} onClick={roleAction.onClick} dataTestId="network-team-roles-action">
            {roleAction.label}
          </Button>
        </Dashboard.Action>
      )}
    </Dashboard.Header>
  );
}

/** The tabs there are: Pessoas when the person may see it, Papéis when the host gives one (R-Q13). */
function tabItems(
  copy: NetworkTeamCopy,
  people: ReactNode | null,
  rolesTab: NetworkTeamRolesTab | undefined,
): TabItem[] {
  const items: TabItem[] = [];
  if (people !== null) items.push({ id: 'people', label: copy.tabs.people, content: people });
  if (rolesTab) items.push({ id: 'roles', label: copy.tabs.roles, content: rolesTab.content });
  return items;
}

/** A role write changes what a person can be given: the team is read again. */
function useReadAgainOn(rolesTab: NetworkTeamRolesTab | undefined, reload: () => Promise<void>): void {
  const changes = rolesTab?.changes;
  useEffect(() => {
    if (changes) void reload();
  }, [changes, reload]);
}

/** The tab row when there are two tabs; the one tab's body alone otherwise. */
function ScreenTabs(props: {
  copy: NetworkTeamCopy;
  items: TabItem[];
  tab: TabId;
  onTab: (tab: TabId) => void;
}): JSX.Element {
  const { copy, items, onTab } = props;
  if (items.length < 2) return <>{items[0]?.content}</>;
  return (
    <Tabs
      items={items}
      value={props.tab}
      onChange={(_event, id) => onTab(id === 'roles' ? 'roles' : 'people')}
      variant="underline"
      closeTabLabel={copy.closeTabLabel}
      aria-label={copy.tabs.ariaLabel}
      dataTestId="network-team-tabs"
    />
  );
}

/**
 * The team's one read. The people are read only for who may see them: the same
 * input that draws Pessoas. A People write changes who holds each role, so both
 * tabs are read again after one.
 */
function useTeamRead(props: NetworkTeamScreenProps) {
  const { rolesTab } = props;
  const { data, reload, retrying } = usePlanLockedRead(props.port, props.planLock, props.showPeople);
  useReadAgainOn(rolesTab, reload);
  const peopleChanged = (): void => {
    void reload();
    rolesTab?.onPeopleChange?.();
  };
  return { data, reload, retrying, peopleChanged };
}

/** "Convidar" is offered once the team is read, in a network, by who may give an access there. */
function invitesHere(data: PlanLockedData<NetworkTeamSnapshot | null>): boolean {
  return data.status === 'ready' && data.snapshot !== null && canInvite(data.snapshot);
}

export function NetworkTeamScreen(props: NetworkTeamScreenProps): JSX.Element {
  const { copy, rolesTab } = props;
  const { data, reload, retrying, peopleChanged } = useTeamRead(props);
  const state = useScreenState();
  const tab: TabId = props.showPeople ? state.tab : 'roles';
  useCloseOnGone(state.opened, data, state.close);

  const people = (
    <PeopleBody
      data={data}
      copy={copy}
      retry={() => void reload()}
      retrying={retrying}
      render={(snapshot, words) => {
        const target = state.opened && freshTarget(state.opened.target, snapshot);
        return (
          <>
            <PeopleTab
              words={words}
              snapshot={snapshot}
              filter={state.filter}
              onFilter={state.setFilter}
              view={state.view}
              onView={state.setView}
              onEditPerson={(person) => state.open({ kind: 'person', person })}
              onEditInvite={(invite) => state.open({ kind: 'invite', invite })}
            />
            {state.opened && target && (
              <AccessPanel
                key={state.opened.key}
                target={target}
                words={words}
                snapshot={snapshot}
                port={props.port}
                defaultRole={props.defaultRole}
                startPlaceId={state.filter.placeId}
                notify={props.notify}
                onClose={state.close}
                onDone={() => {
                  state.close();
                  peopleChanged();
                }}
                onLost={peopleChanged}
              />
            )}
          </>
        );
      }}
    />
  );

  const items = tabItems(copy, props.showPeople ? people : null, rolesTab);
  const inviting = tab === 'people' && invitesHere(data);

  return (
    <Dashboard testIdPrefix="network-team">
      {screenHeader({
        copy,
        onInvite: inviting ? () => state.open({ kind: 'new' }) : null,
        roleAction: tab === 'roles' ? rolesTab?.action : undefined,
      })}
      <Dashboard.Body>
        <ScreenTabs copy={copy} items={items} tab={tab} onTab={state.setTab} />
      </Dashboard.Body>
    </Dashboard>
  );
}
