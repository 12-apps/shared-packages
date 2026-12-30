import { useEffect, useMemo, useState, type ComponentType, type JSX, type ReactNode } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { labelsOf } from '../core/compose';
import { resolveRbacCopy } from '../core/copy';
import { mergeLabelVocabulary } from '../core/contribution';
import type { GovernanceCatalog } from '../governance';
import type { PermissionRegistry } from '../core/types';

import { createRbacApiClient, type RbacApiClient } from './api';
import { RbacProvider } from './context';
import type { RbacWebCopy } from './copy';
import { createRbacLabels, type RbacLabels } from './labels';
import {
  holdWhileAway,
  KeptSearchesContext,
  tabToOpen,
  useBackOnTheList,
  type KeptSearches,
} from './list-address';
import type { MemberScreenProps } from './member-view';
import type { RoleSeedDefault } from './role-grid-config';
import { RolesScreen, type RolesScreenProps } from './roles-screen';
import { reportError } from './network-team/report-error';
import { StoreRolesScreen } from './store-chain/store-roles-screen';
import { TeamScreen, type TeamScreenProps } from './team-screen';
import { httpRbacTransport } from './transport';
import type { RbacLocaleHook, RbacWebConfig } from './web-config';

/**
 * The admin surface, whole, on every device: the config resolved once, the
 * permissions read around it, the screens bound to both and the package's own
 * tabs. The two factories (`create-web-rbac.tsx`, `create-device-rbac.tsx`)
 * give it the one thing each device has of its own: how the member screen
 * learns which member and which tab it is on.
 */

/** The "no locale wired" implementation: nobody said, on every render. */
const noLocale: RbacLocaleHook = () => undefined;

/** What a host may still pass the bound roster: its request to open the invite dialog. */
export type TeamScreenRequest = Pick<TeamScreenProps, 'inviteRequested' | 'onInviteRequestHandled'>;

/** Which member the bound profile shows, where no route says it. */
export type MemberScreenRequest = Pick<MemberScreenProps, 'userId'>;

/** What each device gives the surface. */
interface SurfaceDevice {
  MemberScreen: ComponentType<MemberScreenProps>;
  /** The lists' searches between two visits, where no address bar holds them. */
  kept: KeptSearches | null;
}

export interface WebRbac {
  /** The whole surface: Papéis + Equipe behind the package's own tabs. */
  page: ComponentType;
  /** The screens individually, for hosts that route them themselves. */
  RolesScreen: ComponentType;
  /** Takes the host's invite request — see {@link TeamScreenProps.inviteRequested}. */
  TeamScreen: ComponentType<TeamScreenRequest>;
  /**
   * One member's profile, at `/team/:userId` — the route the roster's rows open.
   * A host with no such param (a React Native app) hands in the `userId` itself.
   */
  MemberScreen: ComponentType<MemberScreenRequest>;
}

/** The config, resolved once — what every bound component shares. */
interface SurfaceParts {
  api: RbacApiClient;
  permissions: PermissionRegistry<string>;
  governance: GovernanceCatalog;
  /**
   * The labels for the CURRENT reader — a hook, not a table.
   *
   * The rest of this object is genuinely resolved-once config (a client bound
   * to a base URL, the registry, the governance catalog). The words are not,
   * and putting them here as a value is exactly how they came to be frozen:
   * `surfaceParts` runs inside the host's `useMemo`, so a table built here is
   * the language that was in force when the tenant was last switched.
   */
  useLabels: () => RbacLabels;
  copy: RbacWebCopy;
  systemRoles: string[];
  ownerRoles: string[];
  manageRoles: string;
  manageTeam: string;
  /** Undefined when the host named no read gate — see the config field. */
  readRoles: string | undefined;
  seeds: ReadonlyMap<string, RoleSeedDefault>;
  config: RbacWebConfig;
  /** The host's destinations: leaving through one keeps the list as it was. */
  navigate: NonNullable<RbacWebConfig['navigate']>;
  device: SurfaceDevice;
}

const heldNavigate = (to: RbacWebConfig['navigate'], kept: KeptSearches | null): SurfaceParts['navigate'] => ({
  member: holdWhileAway(kept, to?.member),
  roleMembers: holdWhileAway(kept, to?.roleMembers),
});

function surfaceParts(config: RbacWebConfig, device: SurfaceDevice): SurfaceParts {
  const { copy } = config;
  const { permissions, governance, roleTemplates } = config.catalog;
  const useLocale = config.useLocale ?? noLocale;

  /**
   * The three vocabularies, merged for whoever is reading this render.
   *
   * The merge order is unchanged and is the whole reason it is stated in one
   * place: the copy's words for THIS package's own segments sit UNDER the
   * catalog merge — the position its contribution's pt-BR labels used to hold —
   * so a host relabelling a shared segment in its own contribution still wins,
   * and explicit `labels` overrides still win over everything.
   *
   * Memoised on the tag, so a re-render that did not change language does the
   * same work it did before this axis existed: none. `createRbacLabels` returns
   * closures the grids and the picker hold, so a fresh object per render would
   * also invalidate every `useMemo` keyed on it downstream.
   */
  function useLabels(): RbacLabels {
    // Hooks may not be called conditionally, so the no-op stands in for an
    // absent seam rather than the call site branching on it.
    const locale = useLocale();
    return useMemo(
      () =>
        createRbacLabels(
          mergeLabelVocabulary(
            mergeLabelVocabulary(copy.permissionLabels, labelsOf(config.catalog, locale)),
            resolveRbacCopy(config.labels ?? {}, locale),
          ),
        ),
      [locale],
    );
  }

  // The assignable SYSTEM roles — every template except the owner tier,
  // which is never assignable from the roster.
  const systemRoles = roleTemplates
    .filter((role) => !governance.ownerRoles.includes(role.name))
    .map((role) => role.name);
  return {
    api: createRbacApiClient(
      config.apiBase,
      config.transport ?? httpRbacTransport(copy.operationFailed),
    ),
    permissions,
    governance,
    useLabels,
    copy,
    systemRoles,
    ownerRoles: [...governance.ownerRoles],
    manageRoles: config.gatePermissions?.manageRoles ?? 'roles:manage',
    manageTeam: config.gatePermissions?.manageTeam ?? 'team:manage',
    readRoles: config.gatePermissions?.readRoles,
    seeds: config.roleSeeds ?? new Map(),
    config: config as RbacWebConfig,
    navigate: heldNavigate(config.navigate, device.kept),
    device,
  };
}

/** Fetches the caller's own set once and provides it to the screens. */
function WithPermissions({
  parts,
  children,
}: {
  parts: SurfaceParts;
  children: ReactNode;
}): JSX.Element {
  const [permissions, setPermissions] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    parts.api
      .myPermissions()
      .then((list) => {
        if (!cancelled) setPermissions(list);
      })
      .catch((failure: unknown) => {
        // A read the effect moved past (StrictMode's first run) is no failure it shows, nor one it reports.
        if (cancelled) return;
        setError(parts.copy.permissionsLoadFailed);
        reportError(parts.config.onError, failure, 'permissions-load');
      });
    return () => {
      cancelled = true;
    };
  }, [parts]);

  if (error) return <Stack><Text>{error}</Text></Stack>;
  if (!permissions) return <Stack><Text>{parts.copy.loading}</Text></Stack>;
  return (
    <KeptSearchesContext.Provider value={parts.device.kept}>
      <RbacProvider permissions={permissions}>{children}</RbacProvider>
    </KeptSearchesContext.Provider>
  );
}

function BoundRolesScreen({ parts }: { parts: SurfaceParts }): JSX.Element {
  const labels = parts.useLabels();
  const props: RolesScreenProps = {
    api: parts.api,
    permissions: parts.permissions,
    governance: parts.governance,
    labels,
    managePermission: parts.manageRoles,
    readPermission: parts.readRoles,
    tenantSlug: parts.config.tenantSlug,
    copy: parts.copy,
    seeds: parts.seeds,
    breadcrumb: parts.config.breadcrumbs?.roles,
    onOpenMembers: parts.navigate.roleMembers,
    renderVersionHistory: parts.config.renderVersionHistory,
    bulkSlot: parts.config.rolesBulkSlot,
    onError: parts.config.onError,
  };
  const chain = parts.config.storeChain;
  return chain ? <StoreRolesScreen {...props} chain={chain} /> : <RolesScreen {...props} />;
}

function BoundTeamScreen({
  parts,
  request,
}: {
  parts: SurfaceParts;
  request?: TeamScreenRequest;
}): JSX.Element {
  const labels = parts.useLabels();
  return (
    <TeamScreen
      api={parts.api}
      onError={parts.config.onError}
      labels={labels}
      systemRoles={parts.systemRoles}
      ownerRoles={parts.ownerRoles}
      managePermission={parts.manageTeam}
      defaultInviteRole={parts.config.defaultInviteRole}
      inviteOptions={parts.config.inviteOptions}
      copy={parts.copy}
      breadcrumb={parts.config.breadcrumbs?.team}
      onOpenMember={parts.navigate.member}
      extraColumns={parts.config.teamExtraColumns}
      rowActionIds={parts.config.teamRowActionIds}
      inviteRequested={request?.inviteRequested}
      onInviteRequestHandled={request?.onInviteRequestHandled}
      refusalAction={parts.config.refusalAction}
      storeChain={parts.config.storeChain}
    />
  );
}

function BoundMemberScreen({
  parts,
  userId,
}: {
  parts: SurfaceParts;
  userId: string | undefined;
}): JSX.Element {
  const labels = parts.useLabels();
  const { MemberScreen } = parts.device;
  return (
    <MemberScreen
      api={parts.api}
      labels={labels}
      copy={parts.copy}
      formatters={parts.config.formatters}
      userId={userId}
      onError={parts.config.onError}
      breadcrumb={parts.config.breadcrumbs?.member}
      renderExtra={parts.config.renderMemberExtra}
    />
  );
}

type TabKey = 'roles' | 'team';

/** The two tabs in display order — keys fixed, labels the host's. */
function tabsOf(copy: RbacWebCopy): readonly { key: TabKey; label: string }[] {
  return [
    { key: 'roles', label: copy.tabs.roles },
    { key: 'team', label: copy.tabs.team },
  ];
}

function RbacAdminTabs({ parts }: { parts: SurfaceParts }): JSX.Element {
  const { kept } = parts.device;
  // Back from a member on a device: the tab the lists were left on.
  const [tab, setTab] = useState<TabKey>(() => (tabToOpen(kept) === 'team' ? 'team' : 'roles'));
  // The switch always takes the other list off screen, however slow the device.
  const show = holdWhileAway(kept, setTab, Infinity);
  // From what is on screen, not from a press: the first tab opens with none.
  useEffect(() => {
    if (kept) kept.tab = tab;
  }, [kept, tab]);
  return (
    <Stack gap={2}>
      <Stack direction="row" gap={1} role="tablist">
        {tabsOf(parts.copy).map((entry) => (
          <Button
            key={entry.key}
            variant={tab === entry.key ? 'solid' : 'text'}
            role="tab"
            aria-selected={tab === entry.key}
            dataTestId={`rbac-tab-${entry.key}`}
            onClick={() => entry.key !== tab && show(entry.key)}
          >
            {entry.label}
          </Button>
        ))}
      </Stack>
      <Box>
        {tab === 'roles' ? <BoundRolesScreen parts={parts} /> : <BoundTeamScreen parts={parts} />}
      </Box>
    </Stack>
  );
}

export function createRbacSurface<P extends string = string>(
  config: RbacWebConfig<P>,
  device: SurfaceDevice,
): WebRbac {
  const parts = surfaceParts(config, device);
  return {
    page: () => (
      <WithPermissions parts={parts}>
        <RbacAdminTabs parts={parts} />
      </WithPermissions>
    ),
    RolesScreen: () => (
      <WithPermissions parts={parts}>
        <BoundRolesScreen parts={parts} />
      </WithPermissions>
    ),
    TeamScreen: (request: TeamScreenRequest) => (
      <WithPermissions parts={parts}>
        <BoundTeamScreen parts={parts} request={request} />
      </WithPermissions>
    ),
    MemberScreen: function MemberSurface({ userId }: MemberScreenRequest) {
      useBackOnTheList(device.kept);
      return (
        <WithPermissions parts={parts}>
          <BoundMemberScreen parts={parts} userId={userId} />
        </WithPermissions>
      );
    },
  };
}
