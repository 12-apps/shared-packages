/**
 * The config `createWebEntitlements` closes over — everything the host knows
 * and the surface does not.
 */
import type { AnchorHTMLAttributes, ComponentType, ReactNode, Ref } from 'react';

import type { EntitlementsWebCopy, ResolvedEntitlementsWebCopy } from './copy';

/** Where the tenant's own switch for a feature lives, as the HOST routes it. */
export interface TenantSwitchLocation {
  /** App-relative path, handed to {@link WebEntitlementsConfig.LinkComponent}. */
  path: string;
  /** The screen's name as the link text reads it, in the host's own words. */
  label: string;
}

/**
 * The link primitive — the host's router owns navigation, not this package.
 *
 * It takes every prop an anchor takes, plus `to` for `href` and a forwarded
 * `ref`, and an adapter MUST pass ALL of them to the element it renders
 * (`<RouterLink {...props} />`, never a hand-picked few). A surface may paint
 * the link as a button: the button's look comes in as `className` and its
 * keyboard focus ring as the `onFocus`/`onBlur` handlers and the `ref` it
 * owns, so an adapter that forwards only `to` and `onClick` still navigates
 * but draws a bare link with no visible focus.
 */
export interface EntitlementsLinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  children: ReactNode;
  'data-testid'?: string;
  ref?: Ref<HTMLAnchorElement>;
}

export interface WebEntitlementsConfig {
  /**
   * The mount the API half answers at, e.g. `/api/admin/acme` — the same base
   * the host handed `entitlementsRouter`. The surface builds `/plan` and
   * `/plan/request` out of it.
   */
  apiBase: string;
  /** Defaults to the global `fetch`. The seam a test (or a proxy) replaces. */
  fetchImpl?: typeof fetch;
  /**
   * Whether THIS caller holds `plan:request` — the host's resolved RBAC
   * answer, passed in rather than computed here, because a browser cannot hold
   * policy. The write is refused server-side either way; this only decides
   * whether to render a button that would answer 403.
   *
   * REQUIRED: it used to default to `false`, which renders a plan screen with
   * no way to ask for a plan on it. Fail-closed, and therefore silent — the
   * only symptom is a button nobody ever sees.
   */
  canRequestPlanChange: boolean;
  /**
   * Every sentence the screens render — REQUIRED, the host's words. pt-BR
   * hosts pass `PT_BR_ENTITLEMENTS_WEB_COPY` from `./pt-BR` (re-exported at
   * `@12-apps/entitlements/react`).
   */
  copy: EntitlementsWebCopy;
  /**
   * Where the tenant's own switch for a `disabled-by-tenant` feature lives.
   * Return null for a feature with no dedicated screen; the row then renders
   * without a link. Host routes are the host's — this package cannot know
   * them.
   */
  switchLocation?: (feature: string) => TenantSwitchLocation | null;
  /** The plan screen's own path, for the prompt host's "Ver todos os planos". */
  plansPath?: string;
  /**
   * Where the host routes the feature AUDIT — the same surface's other half.
   * Optional like `plansPath`, and for the same reason: a host that mounts no
   * such route gets no link rather than a dead one.
   */
  featuresPath?: string;
  /**
   * The anchor the surface renders links with. Defaults to a plain `<a>` over
   * `to` on the web, in the theme's primary ink and 40 px tall to press: pass the router's `Link` so client-side navigation
   * survives. On a device the default follows the router bound by
   * `@12-apps/ui`'s `NavigationProvider`, so a native host passes nothing.
   *
   * The plan comparison does not use it: its links are `@12-apps/ui`'s `Link`,
   * which follows the router bound by that package's `NavigationProvider`, and
   * is a plain anchor (a full page load) where none is mounted.
   */
  LinkComponent?: ComponentType<EntitlementsLinkProps>;
}

/** The config with every optional field resolved. */
export interface ResolvedWebConfig {
  apiBase: string;
  fetchImpl: typeof fetch;
  canRequestPlanChange: boolean;
  copy: ResolvedEntitlementsWebCopy;
  switchLocation: (feature: string) => TenantSwitchLocation | null;
  plansPath: string | null;
  featuresPath: string | null;
  /** Undefined draws the package's default (`surface-link.tsx`). */
  LinkComponent: ComponentType<EntitlementsLinkProps> | undefined;
}
