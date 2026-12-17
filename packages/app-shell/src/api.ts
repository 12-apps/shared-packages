/**
 * `@12-apps/app-shell/api`: the typed JSON API client alone, for a screen that
 * runs on every device.
 *
 * The root entry is framework-free but it also carries the stale-chunk
 * recovery, which reloads the document and keeps its guard in
 * `sessionStorage`; on React Native the root resolves to its own build
 * (`index.native.ts`), whose recovery does neither. What a screen needs
 * to read and write its API is only `apiFetch`, `ApiError`, `restResult` and the
 * path helpers, and those use nothing but `fetch`. This entry re-exports exactly
 * them, and its `exports` entry carries a `react-native` condition that names
 * the same build, because there is nothing platform-specific to swap.
 *
 * `ApiError` here IS the root's: tsup's `splitting` emits `core/api` once and
 * every entry imports that chunk, so `instanceof ApiError` holds across entries
 * (see `tsup.config.ts`). `__tests__/api-entry.test.ts` holds that and the
 * closure.
 *
 * On React Native, `apiFetch` fetches the path it is given: a native host
 * passes an absolute URL (`joinApiPath(base, path)`), where a same-origin SPA
 * passes a relative one. React Native's `fetch` ignores `credentials`; its
 * cookie jar carries the session.
 */
export { ApiError, apiFetch, type ApiFetchOptions } from './core/api';

export { joinApiPath, stripTrailingSlashes } from './core/paths';

export { restResult, type RestResultFallbacks, type Result } from './core/rest-result';
export { EN_US_REST_RESULT_FALLBACKS } from './core/en-US';
export { REST_RESULT_FALLBACKS } from './core/locales';
export { PT_BR_REST_RESULT_FALLBACKS } from './core/pt-BR';
