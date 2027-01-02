import { SonnerProvider } from '@12-apps/ui/feedback/Sonner';
import { ToastContainer, ToastProvider } from '@12-apps/ui/feedback/Toast';
import { Screen } from '@12-apps/ui/layout/Screen';
import { Stack } from '@12-apps/ui/layout/Stack';
import { UiProvider } from '@12-apps/ui/provider';
import { PortalHost } from '@12-apps/ui/utility/Portal';
import * as React from 'react';
import { useColorScheme, View } from 'react-native';

import { AiConnectView, GuidedOnboardingView } from './AiConnectView';
import { AttentionSection } from './AttentionSection';
import { AuditTrailView } from './AuditTrailView';
import { AutocompleteSections } from './AutocompleteSections';
import { CameraSection } from './CameraSections';
import { RbacView } from './RbacView';
import { EdgePairs } from './ChoiceRowPieces';
import { CreatableSelectSections } from './CreatableSelectSections';
import { DataViewsSection } from './DataViewsSection';
import { DialogPlacementSection } from './DialogPlacementSection';
import { DiscountsView } from './DiscountsView';
import { DraggableSection } from './DraggableSection';
import { EmailPreviewsSection } from './EmailPreviewsSection';
import { EntitlementsView } from './EntitlementsView';
import { FeatureFlagsSection } from './FeatureFlagsSection';
import { FormKinds } from './FormKinds';
import { Gallery, OverlaySections } from './Gallery';
import { IntegrationLogView } from './IntegrationLogView';
import { NotificationsSection } from './NotificationsSection';
import { RouteSections } from './RouteSections';
import { SelectListDocument, SelectListSections } from './SelectListSections';
import { ShellSection } from './ShellSection';
import { StorageSection } from './StorageSection';
import { TenantDomainsView } from './TenantDomainsView';
import { TenantLifecycleView } from './TenantLifecycleView';
import { ToastHostSection } from './ToastHostSection';
import { TotalFormSections } from './TotalFormSections';
import { TutorialOverlaySection } from './TutorialOverlaySection';
import { ProductResearchView } from './ProductResearchView';
import { AuthScreensSection } from './AuthScreensSection';

/** A query on the web export, `?mode=dark` or `?view=overlays`; a device has no `location`. */
function queryParam(name: string): string | null {
  const search = (globalThis as { location?: { search?: string } }).location?.search ?? '';
  return new URLSearchParams(search).get(name);
}

/** The views whose overlays are drawn at a `PortalHost` mounted at the root. */
const PORTAL_VIEWS = new Set(['autocomplete', 'creatable-select', 'tutorial', 'toast-host', 'notifications', 'rbac']);

/** The views drawn by one section with no query of their own. */
const PLAIN_VIEWS: Record<string, (mode: 'light' | 'dark') => React.JSX.Element> = {
  camera: () => <CameraSection />,
  rbac: () => <RbacView />,
  autocomplete: () => <AutocompleteSections />,
  'creatable-select': () => <CreatableSelectSections />,
  'select-list': () => <SelectListSections />,
  'email-previews': () => <EmailPreviewsSection />,
  entitlements: () => <EntitlementsView screen={queryParam('screen') ?? 'page'} state={queryParam('state')} />,
  discounts: () => <DiscountsView state={queryParam('state')} locale={queryParam('locale')} />,
  'feature-flags': () => <FeatureFlagsSection />,
  'integration-log': () => <IntegrationLogView />,
  'audit-trail': () => <AuditTrailView fontScale={Number(queryParam('fontScale')) || undefined} />,
  tutorial: () => <TutorialOverlaySection />,
  'data-views': () => <DataViewsSection />,
  'dialog-placement': () => <DialogPlacementSection />,
  route: () => <RouteSections />,
  shell: (mode) => <ShellSection mode={mode} />,
  'toast-host': () => <ToastHostSection />,
  notifications: () => <NotificationsSection />,
  'choice-edge': () => <EdgePairs />,
  'auth-screens': () => <AuthScreensSection />,
  'product-research': () => <ProductResearchView failed={queryParam('read') === 'fails'} />,
  'tenant-domains': () => <TenantDomainsView screen={queryParam('screen') ?? 'domains'} state={queryParam('state') || 'all'} />,
  'tenant-lifecycle': () => <TenantLifecycleView screen={queryParam('screen') ?? 'page'} state={queryParam('state')} />,
  'ai-connect': () => <AiConnectView step={queryParam('step')} host={queryParam('host') ?? 'claude'} />,
  'guided-onboarding': () => <GuidedOnboardingView />,
  storage: () => <StorageSection />,
};

// The research's caveats open over the screen, at the root's host too.
PORTAL_VIEWS.add('product-research');
// The close's dialog and the archive's panel do too.
PORTAL_VIEWS.add('tenant-lifecycle').add('tenant-domains');
// The question before an assistant is disconnected does too.
PORTAL_VIEWS.add('ai-connect');
// The discount form, its pickers and the bulk dialog do too.
PORTAL_VIEWS.add('discounts');
// The attention button's list and settings do too.
PORTAL_VIEWS.add('attention');

/** The views drawn in the root itself, with no `Screen` around them. */
const ROOT_VIEWS: Record<string, () => React.JSX.Element> = {
  'select-list-document': () => <SelectListDocument />,
  draggable: () => <DraggableSection />,
  attention: () => <AttentionSection folds={queryParam('fold') === '1'} />,
};

/** What the `Screen` holds: the sections of one view, or the whole gallery. */
function Sections({ view, mode }: { view: string | null; mode: 'light' | 'dark' }): React.JSX.Element {
  switch (view) {
    case 'overlays':
      return (
        <Stack gap={3} testID="gallery-overlays">
          <OverlaySections />
        </Stack>
      );
    case 'form-kinds':
      return <FormKinds open={queryParam('open')} />;
    case 'total-form':
      return <TotalFormSections form={queryParam('form')} />;
    default: {
      const Plain = view !== null && Object.hasOwn(PLAIN_VIEWS, view) ? PLAIN_VIEWS[view] : undefined;
      return Plain ? Plain(mode) : <Gallery />;
    }
  }
}

/**
 * Exercise the published screen boundary and every native component through
 * Metro. The scheme is the system's, unless `?mode=dark` or `?mode=light`
 * asks for one (a spec shoots the gallery in both). `?view=overlays` renders
 * the overlay sections alone, so a viewport-sized shot holds them, and
 * `?view=camera` the QrCamera section alone, so the gallery never asks for
 * the camera. `?view=select-list` renders the places a `Select`'s open list has
 * to escape, and `?view=select-list-document` one on a page whose document
 * scrolls, with no `Screen` around it. `?view=form-kinds` renders the children
 * of an inline form one by one, `&open=dialog` with that overlay open.
 * `?view=autocomplete` is the Autocomplete's places and states, under a
 * `PortalHost` mounted at the root, and `?view=tutorial` the tour over its
 * targets, under one too.
 * `?view=creatable-select` is the CreatableSelect's, the same way.
 * `?view=rbac` is the roles, the roster and one member of
 * `@12-apps/rbac/react`, the same way.
 * `?view=total-form` is a form with every field of `form/total-form`,
 * `&form=long` one with long texts and `&form=steps` one in steps.
 * `?view=data-views` is the whole DataViews table alone, in server mode.
 * `?view=dialog-placement` is a `Dialog` placed by the window's width.
 * `?view=draggable` is a round button and an edge tab that can be dragged.
 * `?view=attention` is the attention button of `@12-apps/notifications/attention/react`
 * over a page, `&fold=1` resting folded on the edge.
 * `?view=route` is a route that crashes and a list with no address bar
 * (`@12-apps/observability-frontend/react`, `@12-apps/app-shell/react/server-data-views`).
 * `?view=shell` is the shell of an app (`@12-apps/app-shell/react`), whose
 * consent dialog covers the screen until it is accepted.
 * `?view=choice-edge` is the ChoiceRow pairs that `choice-row.spec.ts` resizes
 * about 74 times a test: each resize lays out only them, not the whole gallery.
 * `?view=integration-log` renders the diagnostics screen of
 * `@12-apps/integration-log-ui` alone.
 * `?view=audit-trail` renders the trail of `@12-apps/audit` alone.
 * `?view=product-research` renders the research screens of
 * `@12-apps/product-research-ui`, `&read=fails` a research that cannot be read.
 * `?view=tenant-lifecycle` renders the lifecycle screens of `@12-apps/tenant`:
 * the close page, `&screen=platform` the archive, `&screen=gone` the refusal.
 * `?view=ai-connect` is the connect flow of `@12-apps/mcp/react` from its start,
 * `&step=copy` at that step of `&host=`, `&step=done` its board; and
 * `?view=guided-onboarding` the section of `@12-apps/onboarding` it runs on.
 * `?view=tenant-domains` renders the custom-domains card of `@12-apps/tenant`,
 * `&screen=network` its network overview.
 * `?view=entitlements` renders the plan page of `@12-apps/entitlements`,
 * `&screen=summary` its summary, `&screen=locked` a page the plan locks.
 * `?view=discounts` is the discounts admin of `@12-apps/discounts`,
 * `&state=empty`, `fails` or `refused` what its server answers.
 * `?view=email-previews` renders the mail preview page of
 * `@12-apps/notifications/email/previews/react`, and `?view=toast-host` the
 * toast host of `@12-apps/notifications/toast/react`, under a `PortalHost`
 * mounted at the root. `?view=notifications` is the bell, the panel and the
 * preferences screen of `@12-apps/notifications/react`, the same way.
 * `?view=feature-flags` is the management screen of
 * `@12-apps/feature-flags/react`. `?view=auth-screens` renders the screens of
 * `@12-apps/auth/react`. `?view=storage` is the upload page and the image
 * field of `@12-apps/storage/react`. The toast container and the
 * Sonner provider are written in the root view, around or beside the `Screen`,
 * as an app writes them.
 */
export function App(): React.JSX.Element {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const asked = queryParam('mode');
  const mode = asked === 'dark' || asked === 'light' ? asked : system;
  const theme = React.useMemo(() => ({ mode }) as const, [mode]);
  const view = queryParam('view');
  const Root = PORTAL_VIEWS.has(view ?? '') ? PortalHost : React.Fragment;
  const RootView = view !== null && Object.hasOwn(ROOT_VIEWS, view) ? ROOT_VIEWS[view] : undefined;
  return (
    <UiProvider theme={theme}>
      <ToastProvider>
        <Root>
          <View style={{ flex: 1 }}>
            <SonnerProvider dismissLabel="Fechar aviso" hiddenCountLabel={(count) => `Mais ${count}`}>
              {RootView ? (
                <RootView />
              ) : (
                <Screen dataTestId="app-root" p={2} gap={3}>
                  <Sections view={view} mode={mode} />
                </Screen>
              )}
            </SonnerProvider>
            <ToastContainer position="bottom-center" closeLabel="Fechar aviso" />
          </View>
        </Root>
      </ToastProvider>
    </UiProvider>
  );
}
