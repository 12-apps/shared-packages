/**
 * The web field's configuration, and the check that refuses an incomplete one
 * when the host builds it rather than on the first keystroke.
 */

import type { FailureReason, LookupResult, PostalFormat, StreetSearchResult } from '../core/types';
import { postalFormat, type PostalFormatCode } from '../countries/formats';

/**
 * Every word the field shows. All required: the package carries no copy, so a
 * host in any language passes its own.
 */
export interface PostalCodeWords {
  /** The field's label, drawn inside the box. */
  readonly label: string;
  /** The placeholder, usually the mask's shape. */
  readonly placeholder: string;
  /** The status line while the lookup runs. */
  readonly loading: string;
  /** The status line after an answer filled the address. */
  readonly found: string;
  /** The status line for a complete code no provider knows. */
  readonly notFound: string;
  /** The status line when no provider could be asked (down, slow, limited): type the address. */
  readonly failed: string;
}

/** The status line's words, in the order a reader meets them. */
const WORD_KEYS: readonly (keyof PostalCodeWords)[] = [
  'label',
  'placeholder',
  'loading',
  'found',
  'notFound',
  'failed',
];

/**
 * The words of a required postal code and of the street search (staff
 * screens). All required once any staff piece is used.
 */
export interface PostalCodeStaffWords {
  /** The field's label while the code is required. */
  readonly requiredLabel: string;
  /** Under an empty required code: why it is asked. */
  readonly help: string;
  /** While the street search runs. */
  readonly searching: string;
  /** Under a code the street search filled. */
  readonly filled: string;
  /** The question above the listed codes. */
  readonly pickPostalCode: string;
  /** The box that lets the address go without a code (`allowNoPostalCode`). */
  readonly noPostalCode: string;
  /** Shown while that box is ticked: what going without a code means. */
  readonly noPostalCodeWarning: string;
  /** In place of the help line when the street search failed. Its own key, apart from `words.failed` (the lookup's). */
  readonly searchFailed: string;
  /** In place of the help line when the host's budget refused the street search. */
  readonly limited: string;
}

/**
 * The words of the on-request street search step (`streetSearch: 'onRequest'`),
 * on top of {@link PostalCodeStaffWords}, whose `searching`, `searchFailed`,
 * `limited` and `noPostalCode` it reuses. All required with that mode, but
 * `state` and `stateNeeded`, which fall back to their pt-BR defaults
 * ({@link SEARCH_STEP_WORD_DEFAULTS}).
 */
export interface PostalCodeSearchStepWords {
  /** The button under the code field: opens the search step. */
  readonly dontKnowPostalCode: string;
  /** The step's title. */
  readonly searchTitle: string;
  /** The step's close button. */
  readonly close: string;
  /** The street input's label. */
  readonly street: string;
  /** The town input's label. */
  readonly town: string;
  /** The state input's label, beside the town. Default "UF". */
  readonly state?: string;
  /** Under the town and state when a town was searched with no state, so the town was not used. Default "Preencha a UF para buscar nesta cidade.". */
  readonly stateNeeded?: string;
  /** The search button. */
  readonly search: string;
  /** The question above the listed codes. */
  readonly pick: string;
  /** Nothing was found. */
  readonly none: string;
  /** Under the code a pick filled. */
  readonly filledFromStreet: string;
  /** Under the code while "no postal code" is on. */
  readonly noPostalCodeOn: string;
  /** The button under the field while "no postal code" is on: gives the code field back. */
  readonly typePostalCode: string;
}

/** The step's words with the optional ones resolved to their defaults. */
export type ResolvedSearchStepWords = Required<PostalCodeSearchStepWords>;

/** The pt-BR words a host may leave out of the step. */
const SEARCH_STEP_WORD_DEFAULTS: Pick<ResolvedSearchStepWords, 'state' | 'stateNeeded'> = {
  state: 'UF',
  stateNeeded: 'Preencha a UF para buscar nesta cidade.',
};

const OPTIONAL_STEP_WORD_KEYS = ['state', 'stateNeeded'] as const;

/** The staff words as a host passes them: the step's are required only with `streetSearch: 'onRequest'`. */
export type PostalCodeStaffWordsInput = PostalCodeStaffWords & Partial<PostalCodeSearchStepWords>;

const STEP_WORD_KEYS: readonly (keyof PostalCodeSearchStepWords)[] = [
  'dontKnowPostalCode',
  'searchTitle',
  'close',
  'street',
  'town',
  'search',
  'pick',
  'none',
  'filledFromStreet',
  'noPostalCodeOn',
  'typePostalCode',
];

const STAFF_WORD_KEYS: readonly (keyof PostalCodeStaffWords)[] = [
  'requiredLabel',
  'help',
  'searching',
  'filled',
  'pickPostalCode',
  'noPostalCode',
  'noPostalCodeWarning',
  'searchFailed',
  'limited',
];

/**
 * The words of the CEP doubt (`PostalCodeCheck`), on top of the staff words
 * (`searching`, `pickPostalCode`, `searchFailed` and `limited` are read from
 * those). All required once the doubt is used.
 */
export interface PostalCodeCheckWords {
  /** The warning under a code that names another street: the code (masked), its street and its town, either may be missing. */
  readonly mismatch: (postalCode: string, street: string | null, town: string | null) => string;
  /** `doubtCheck: 'onSave'`: the warning that holds the first save, with the code (masked) and the street it belongs to. */
  readonly saveDoubt: (postalCode: string, street: string | null) => string;
  /** The button that looks for the typed street's codes. */
  readonly findPostalCode: string;
  /** The button that empties the code. */
  readonly clearPostalCode: string;
  /** Above the codes of other streets with the same name. */
  readonly otherStreets: string;
  /** The street has no code to list. */
  readonly notFound: string;
}

const CHECK_WORD_KEYS: readonly (keyof PostalCodeCheckWords)[] = [
  'mismatch',
  'saveDoubt',
  'findPostalCode',
  'clearPostalCode',
  'otherStreets',
  'notFound',
];

/**
 * When the doubt is asked:
 * - `live` — while the form is filled, the warning shows with its two answers;
 * - `onSave` — nothing shows while filling: the host's save asks `confirmSave()`, and the first save with a code of another street is held.
 */
export type DoubtCheckMode = 'live' | 'onSave';

/** What the street search asks: the trimmed street, and the town only with its state. */
export interface PostalCodeStreetQuery {
  readonly street: string;
  readonly city?: string;
  readonly state?: string;
}

/**
 * When the street search runs:
 * - `auto` — by itself, once the street and the town are typed and the code is empty;
 * - `onRequest` — only when the person asks for it.
 */
export type StreetSearchMode = 'auto' | 'onRequest';

/** What a report names: the operation and how it failed, never the address. */
export interface PostalCodeReportContext {
  readonly level: 'error';
  readonly operation: 'searchByStreet';
  /** The HTTP status, when the host's search threw an error that carried one. */
  readonly status?: number;
  /** `threw` (the search rejected), `malformed` (an answer of the wrong shape), or the answer's own reason. */
  readonly reason: Exclude<FailureReason, 'limited'> | 'threw' | 'malformed';
}

/** The host's error port: called once per failed street search. */
export type PostalCodeReport = (error: Error, context: PostalCodeReportContext) => void;

/** What `createWebPostalCode` and the storefront field take. Every key but `focusNumber` is required. */
export interface PostalCodeConfig {
  /** The registry country whose mask and rule the field applies (`'BR'`). */
  readonly country: PostalFormatCode;
  /**
   * Resolves a complete code, given in the country's bare normal form (eight
   * digits for Brazil). Usually a call to the host's `@12-apps/postal-code/server`
   * route. A throw or a rejection is read as `failed`.
   */
  readonly lookup: (postalCode: string) => Promise<LookupResult>;
  /** Every word the field shows. */
  readonly words: PostalCodeWords;
  /**
   * The form's test-id prefix. The field's input is `<prefix>-postal-code`, and
   * the field finds the form's street (`<prefix>-street`) and number
   * (`<prefix>-number`) by it.
   */
  readonly testIdPrefix: string;
  /**
   * Moves the cursor to the form's number field. Called a frame after a lookup
   * filled the street while the number is empty, and only when the cursor is
   * nowhere, in the postal code or in the street. Default: focus
   * `[data-testid="<prefix>-number"]` and scroll it to the middle of the screen.
   */
  readonly focusNumber?: () => void;
  /**
   * Staff screens only: the street search, usually a call to the host's
   * `/postal-code-search` route. Without it there is no street search. With
   * it, `report` and `staffWords` are required.
   */
  readonly searchByStreet?: (query: PostalCodeStreetQuery) => Promise<StreetSearchResult>;
  /** When the street search runs. Default `auto`. Read only with `searchByStreet`. */
  readonly streetSearch?: StreetSearchMode;
  /** Where a failed street search is reported. Required with `searchByStreet`. */
  readonly report?: PostalCodeReport;
  /**
   * The staff pieces' words. Required with `searchByStreet`, and for a field
   * drawn `required`. With `streetSearch: 'onRequest'` the step's words are
   * required too ({@link PostalCodeSearchStepWords}).
   */
  readonly staffWords?: PostalCodeStaffWordsInput;
  /** When the doubt is asked. Default `live`. Read only by the doubt (`usePostalCodeDoubt`, `PostalCodeCheck`). */
  readonly doubtCheck?: DoubtCheckMode;
  /** The doubt's words. Required by `usePostalCodeDoubt`; with it, `searchByStreet`, `report` and `staffWords` too. */
  readonly checkWords?: PostalCodeCheckWords;
}

/** A checked configuration, with the country's format resolved. */
export interface ResolvedPostalCodeConfig {
  readonly country: PostalFormatCode;
  readonly format: PostalFormat;
  readonly lookup: (postalCode: string) => Promise<LookupResult>;
  readonly words: PostalCodeWords;
  readonly testIdPrefix: string;
  readonly focusNumber?: () => void;
  readonly searchByStreet?: (query: PostalCodeStreetQuery) => Promise<StreetSearchResult>;
  readonly streetSearch: StreetSearchMode;
  readonly report?: PostalCodeReport;
  readonly staffWords?: PostalCodeStaffWordsInput;
  readonly doubtCheck: DoubtCheckMode;
  readonly checkWords?: PostalCodeCheckWords;
}

const fail = (what: string): never => {
  throw new Error(`@12-apps/postal-code: ${what}`);
};

/** Throws unless every word is a non-blank string. */
function checkWords(words: PostalCodeWords): void {
  if (typeof words !== 'object' || words === null) fail('config.words is required');
  for (const key of WORD_KEYS) {
    if (typeof words[key] !== 'string' || words[key].trim() === '') fail(`config.words.${key} is required`);
  }
}

/** Throws unless every staff word is a non-blank string. */
function checkStaffWords(words: PostalCodeStaffWordsInput): void {
  if (typeof words !== 'object' || words === null) fail('config.staffWords must be an object');
  for (const key of STAFF_WORD_KEYS) {
    if (typeof words[key] !== 'string' || words[key].trim() === '') fail(`config.staffWords.${key} is required`);
  }
}

/** Throws unless the doubt's words are all there, and its mode is one of the two. */
function checkDoubt({ doubtCheck, checkWords: given }: PostalCodeConfig): void {
  if (![undefined, 'live', 'onSave'].includes(doubtCheck)) fail("config.doubtCheck must be 'live' or 'onSave'");
  if (given === undefined) return;
  if (typeof given !== 'object' || given === null) fail('config.checkWords must be an object');
  for (const key of CHECK_WORD_KEYS) {
    if (!checkWordIsSet(key, given[key])) fail(`config.checkWords.${key} is required`);
  }
}

/** The two sentences are functions of the place; every other word is a non-blank string. */
function checkWordIsSet(key: string, word: unknown): boolean {
  if (key === 'mismatch' || key === 'saveDoubt') return typeof word === 'function';
  return typeof word === 'string' && word.trim() !== '';
}

/** Throws unless the staff keys hang together: a street search needs its report port and its words. */
function checkStaff(config: PostalCodeConfig): void {
  const { searchByStreet, streetSearch, report, staffWords } = config;
  if (staffWords !== undefined) checkStaffWords(staffWords);
  if (searchByStreet === undefined) return;
  if (typeof searchByStreet !== 'function') fail('config.searchByStreet must be a function');
  if (typeof report !== 'function') fail('config.report is required with config.searchByStreet (a function)');
  if (staffWords === undefined) fail('config.staffWords is required with config.searchByStreet');
  checkMode(streetSearch, staffWords);
}

/** Throws unless the street search mode is one of the two; the on-request mode needs the step's words. */
function checkMode(streetSearch: unknown, staffWords: PostalCodeStaffWordsInput | undefined): void {
  if (streetSearch !== undefined && streetSearch !== 'auto' && streetSearch !== 'onRequest') {
    fail("config.streetSearch must be 'auto' or 'onRequest'");
  }
  if (streetSearch === 'onRequest' && staffWords !== undefined) checkStepWords(staffWords);
}

/** Throws unless every word of the on-request step is a non-blank string. */
function checkStepWords(words: PostalCodeStaffWordsInput): void {
  for (const key of STEP_WORD_KEYS) {
    const word = words[key];
    if (typeof word !== 'string' || word.trim() === '') fail(`config.staffWords.${key} is required with config.streetSearch 'onRequest'`);
  }
  for (const key of OPTIONAL_STEP_WORD_KEYS) {
    const word: unknown = words[key];
    if (word !== undefined && (typeof word !== 'string' || word.trim() === '')) fail(`config.staffWords.${key} must be a non-blank string when given`);
  }
}

/** The staff words with the step's included, when the on-request step is configured (a street search and its mode). */
export function searchStepOf(
  config: Pick<ResolvedPostalCodeConfig, 'searchByStreet' | 'streetSearch' | 'staffWords'>,
): (PostalCodeStaffWords & ResolvedSearchStepWords) | null {
  const { searchByStreet, streetSearch, staffWords } = config;
  if (!searchByStreet || streetSearch !== 'onRequest' || staffWords === undefined) return null;
  const words = staffWords as PostalCodeStaffWords & PostalCodeSearchStepWords;
  return {
    ...words,
    state: words.state ?? SEARCH_STEP_WORD_DEFAULTS.state,
    stateNeeded: words.stateNeeded ?? SEARCH_STEP_WORD_DEFAULTS.stateNeeded,
  };
}

/**
 * Checks a configuration and resolves its country.
 *
 * @throws Error naming the first missing or wrong key.
 */
export function resolvePostalCodeConfig(config: PostalCodeConfig): ResolvedPostalCodeConfig {
  const { country, lookup, words, testIdPrefix, focusNumber, searchByStreet, report, staffWords } = config;
  if (typeof lookup !== 'function') fail('config.lookup is required (a function)');
  if (typeof testIdPrefix !== 'string' || testIdPrefix.trim() === '') fail('config.testIdPrefix is required');
  if (focusNumber !== undefined && typeof focusNumber !== 'function') fail('config.focusNumber must be a function');
  checkWords(words);
  checkStaff(config);
  checkDoubt(config);
  return {
    country,
    format: postalFormat(country),
    lookup,
    words,
    testIdPrefix,
    focusNumber,
    searchByStreet,
    streetSearch: config.streetSearch ?? 'auto',
    report,
    staffWords,
    doubtCheck: config.doubtCheck ?? 'live',
    checkWords: config.checkWords,
  };
}
