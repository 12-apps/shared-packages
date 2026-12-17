/**
 * `@12-apps/app-shell` on React Native: the root entry, name for name, with
 * the stale-chunk recovery's native build in place of the web one.
 *
 * The web root (`./index.ts`) is framework-free, and all of it but one module
 * is platform-free too: `./core/chunk-recovery.ts` reloads the document and
 * keeps its guard in `sessionStorage`. This entry exports the same names from
 * the same modules, except that one, which comes from
 * `./core/chunk-recovery.native.ts` (Metro ships one bundle, so no chunk goes
 * stale and there is no document to reload; that file says why each export is
 * what it is). The package's `exports` map points the `react-native`
 * condition of `.` here.
 *
 * It imports each module directly and never `./index` (ADR 0459: a native
 * index does not import the web one). `__tests__/native-root-entry.test.ts`
 * holds the parity: every name the web root exports is exported here, and
 * every one but the recovery's is the very same binding. `ApiError` is the
 * root's own class: tsup's `splitting` emits `core/api` once for every entry.
 */
export { ApiError, apiFetch, type ApiFetchOptions } from './core/api';

export { joinApiPath, stripTrailingSlashes } from './core/paths';

export { restResult, type RestResultFallbacks, type Result } from './core/rest-result';
export { EN_US_REST_RESULT_FALLBACKS } from './core/en-US';
export { REST_RESULT_FALLBACKS } from './core/locales';
export { PT_BR_REST_RESULT_FALLBACKS } from './core/pt-BR';

export { formatBRL, formatMinutesLabel, formatMoney, type MoneyFormat } from './core/format';

export { bandTone, bandToneSeparates, MIN_SURFACE_SEPARATION } from './core/band-tone';

export {
  brandHex,
  brandTone,
  contrastRatio,
  hueGap,
  hueOfHex,
  readableInk,
  separateFromBrand,
  surfaceFor,
  type SurfaceMode,
  DEFAULT_SURFACES,
  EDGE_LIGHTNESS,
  MIN_TEXT_CONTRAST,
  SEMANTIC_HUE_GUARD,
  SEMANTIC_HUE_SHIFT,
  SURFACE_SATURATION,
  TINT_LIGHTNESS,
} from './core/brand-palette';

export {
  clearFreshReloadParam,
  FRESH_RELOAD_PARAM,
  isChunkLoadError,
  loadRouteChunk,
  reloadOntoCurrentBuild,
} from './core/chunk-recovery.native';

export {
  CONSENT_ACCEPT_PATH,
  CONSENT_STATUS_PATH,
  type ConsentStatus,
} from './core/consent-wire';

export {
  resolveAppShellCopy,
  type AppShellCopyResolver,
  type AppShellCopySource,
} from './core/copy';
