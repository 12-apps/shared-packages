/**
 * The app's route error boundary — the CONFIGURATION, not the mechanism.
 *
 * The boundary itself (catch, report, reset on navigation) is
 * `@12-apps/observability-frontend/react`'s `createRouteErrorBoundary`, because
 * catching a render crash is half of browser reporting: `window.onerror` never
 * sees one, so global handlers without a boundary report nothing for the failure
 * mode that blanks the screen.
 *
 * What this module adds is what a crashed page LOOKS like — this design system's
 * `ErrorState`, in the host's own language — and it is built once here so all three
 * of a product's SPAs render the same thing with the same `route-error` test id
 * that their e2e specs select on.
 *
 * ## `onCrash` is REQUIRED
 *
 * `createRouteErrorBoundary` defaults it to observability's own `reportRouteCrash`,
 * and that default is wrong for a host: a product registers noise classifiers
 * (an `ApiError` is not a crash, a stale chunk is not a crash) and reporting
 * straight past them means a crashed page can file an issue for a routine 404. So
 * the reporter is passed in — through the host's OWN observability adapter, which
 * is the import that loads those classifiers.
 */
import { createElement } from 'react';

import { createRouteErrorBoundary } from '@12-apps/observability-frontend/react';

import type { AppShellCopySource } from '../core/copy';

import type { AppShellLocaleHook, AppShellMessages } from './messages';
import { ShellRouteErrorFallback } from './route-error-fallback';

/** Where a caught crash is reported. Matches the boundary's own signature. */
export type RouteCrashReporter = (error: unknown, componentStack?: string | null) => void;

export interface ShellRouteErrorBoundaryConfig {
  /**
   * Where a caught crash is reported. REQUIRED — see the module docstring; a
   * default here silently reports through a path with no noise rules on it.
   */
  onCrash: RouteCrashReporter;
  /** The crashed-page words, or a resolver over a tag-keyed pack. */
  messages: AppShellCopySource<AppShellMessages>;
  /** Which language to read them in. See {@link AppShellLocaleHook}. */
  useLocale?: AppShellLocaleHook;
}

/**
 * Build the boundary, for one renderer's `createShellRouteErrorBoundary`.
 *
 * `loadCurrentBuild` is what the "there is a newer version" button does where a
 * newer build can be fetched. A renderer that ships one bundle leaves it out,
 * and the button is the boundary's own `reload`.
 *
 * Call it ONCE, at module scope (the shell factory does). A boundary rebuilt per
 * render is a new component type each time, so React would unmount and remount
 * everything below it whenever the layout re-renders.
 */
export function buildShellRouteErrorBoundary(
  config: ShellRouteErrorBoundaryConfig,
  loadCurrentBuild?: () => void,
) {
  return createRouteErrorBoundary({
    // `reload`, not `reset`: the usual cause of a crashed page is a chunk that
    // stopped existing at the last deploy, and re-rendering the same tree cannot
    // fetch a file that is gone.
    //
    // The SOURCE is forwarded, never resolved here. This factory runs once at
    // module scope — it has to, or the boundary is a new component type per
    // render — so a `messagesOf` on this line would pick the language at import
    // and hold it for the life of the tab. `ShellRouteErrorFallback` is a
    // component so the choice happens in its own render instead.
    //
    // `createElement` rather than JSX so this module stays JSX-free and reads as
    // the CONFIGURATION it is; the fallback's markup lives beside the markup.
    fallback: ({ error, reload }) =>
      createElement(ShellRouteErrorFallback, {
        error,
        reload,
        messages: config.messages,
        ...(loadCurrentBuild === undefined ? {} : { loadCurrentBuild }),
        ...(config.useLocale === undefined ? {} : { useLocale: config.useLocale }),
      }),
    onCrash: config.onCrash,
  });
}
