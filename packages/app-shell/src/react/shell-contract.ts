/**
 * What a host states and gets back on EVERY renderer: the half of `./config`
 * (the browser) and `./config.native` (React Native) that is the same words.
 *
 * Types only, and none of MUI's, the router's or the browser sign-in's: an app
 * reads these declarations with none of the three installed.
 */
import type { QueryClient } from '@tanstack/react-query';
import type { JSX, ReactNode } from 'react';

import type { EmailAuth, SessionContextValue } from '@12-apps/auth/react/session';

import type { ApiFetchOptions } from '../core/api';
import type { AppShellCopySource } from '../core/copy';

import type { AppShellLocaleHook, AppShellMessages } from './messages';
import type { RouteCrashReporter } from './route-error-boundary-core';

/** The product's own identity — the single source for its user-visible name. */
export interface ShellBrand {
  /**
   * The user-visible product name. REQUIRED: anything rendering the platform's own
   * name reads it from here instead of repeating the literal, so a rebrand is one
   * line — and a default would be a different product's brand.
   *
   * Three kinds of place CANNOT import it and must be kept in sync by hand on a
   * rebrand: a SPA's static `index.html` `<title>`, a service worker's push
   * fallback title, and any lowercase protocol identifier (an MCP server id), which
   * is deliberately not display text.
   */
  name: string;
}

/** The part of the config that means the same on both renderers. */
export interface SharedShellConfig {
  brand: ShellBrand;
  /** Where a caught render crash is reported. REQUIRED. */
  onCrash: RouteCrashReporter;
  /** The host's react-query client. Omit and no `QueryClientProvider` is mounted. */
  queryClient?: QueryClient;
  /**
   * Every string the shell renders — REQUIRED host words, or a RESOLVER that
   * picks a pack per reader (`localeCopy(MY_SHELL_MESSAGES)`).
   *
   * The resolver is what makes the shell's chrome follow whoever has the app
   * open, and it is only worth anything alongside {@link SharedShellConfig.useLocale}:
   * a source with nothing to tell it a tag resolves to the same words forever.
   */
  messages: AppShellCopySource<AppShellMessages>;
  /**
   * Which language the shell reads in — the host's own hook, called inside the
   * renders that show a sentence.
   *
   * A hook rather than a value because the shell is built ONCE, at module scope
   * (it has to be: the boundary and the session context are component types). A
   * tag passed here would be the tag that was true at import, which is the
   * frozen language this field exists to unfreeze. A host on `@12-apps/i18n`
   * passes `useLocale`; a host with one audience passes nothing.
   */
  useLocale?: AppShellLocaleHook;
}

/** The part of the provider tower's props that means the same on both renderers. */
export interface SharedShellProviderProps {
  /**
   * Wrap everything BELOW the session and ABOVE the consent gate.
   *
   * This is the slot a host's own app-wide providers go in — a realtime provider, an
   * impersonation banner. It has to be below the session (they read it) and above
   * the gate (the gate's `useSignal` reads the realtime context), which is a
   * two-sided constraint no single "children" slot can express.
   */
  wrap?: (inner: ReactNode) => ReactNode;
  /** The routed application. */
  children?: ReactNode;
}

/** The part of the shell that means the same on both renderers. */
export interface SharedAppShell {
  /**
   * The session ALONE, for a tree that needs one without the rest of the tower.
   *
   * `Provider` is the whole thing — boundary, theme, session, consent gate,
   * router — which is right for an application entry point and wrong for
   * everything else. A unit test rendering one signed-in component, a Storybook
   * story, a fixture: each needs the session, and none of them wants a consent
   * gate reaching for the terms endpoint or a `BrowserRouter` fighting the one
   * the harness already mounted.
   *
   * Without this a host cannot get there, and cannot work around it either:
   * `useSession` reads the context THIS mount created, so a host that calls
   * `createWebAuth()` itself has a second context, and a component renders under
   * one provider while reading from the other. What that looks like is
   * `useSession must be used within a SessionProvider`, thrown from a tree that
   * visibly has one — which is a bad hour for whoever is holding it.
   *
   * Same instance `Provider` mounts, so a component behaves identically under
   * either.
   */
  SessionProvider: (props: { children: ReactNode }) => JSX.Element;
  /** Read the session; throws outside `Provider` or {@link SharedAppShell.SessionProvider}. */
  useSession: () => SessionContextValue;
  /**
   * The e-mail + password flow: sign up, verify, forget, reset, and add a
   * password to an account that only had a social provider.
   *
   * Here rather than left to each host for the same reason `useSession` is. It
   * is the same base path, the same cookies and the same session that
   * `signInWithPassword` refreshes — a host building its own `createEmailAuth`
   * would be free to point it somewhere else, and the failure would show up as
   * a 404 on a screen nobody tests until someone forgets their password.
   */
  emailAuth: EmailAuth;
  /** The consent gate alone, for a host composing its tree by hand. */
  TermsConsentGate: () => JSX.Element | null;
  brand: ShellBrand;
  /**
   * The shell's strings for the CURRENT reader, so a host renders the same
   * sentences elsewhere in the same language.
   *
   * A hook, and it replaces the resolved `messages` table that used to sit
   * here. That table was read once when the shell was built, so a host
   * rendering "Recarregar" beside the shell's own would have kept rendering it
   * after the reader switched — one screen, two languages, and only the half
   * outside the package wrong.
   */
  useMessages: () => AppShellMessages;
  api: {
    /** Where the surface is mounted, resolved. */
    base: string;
    /**
     * {@link apiFetch}, for a host's own calls — BOUND to {@link SharedAppShell.api.base}.
     *
     * `fetch('/consent/status')` therefore hits `${base}/consent/status`, which is the
     * only reading a `base` sitting beside it can honestly have. Joined with
     * `joinApiPath`, so neither a trailing slash on the base nor a missing leading slash
     * on the path doubles or drops one.
     */
    fetch: <T = unknown>(path: string, options?: ApiFetchOptions) => Promise<T>;
  };
}
