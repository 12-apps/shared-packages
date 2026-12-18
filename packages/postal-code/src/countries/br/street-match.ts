/**
 * How a Brazilian street is read: its kind ("Rua", "Av.", "Travessa"…) and
 * its name, so two spellings of one street compare as one, the street search
 * asks the provider the name without its kind, and a search lists the typed
 * street's own codes first (FUT-4889).
 *
 * Pure. The kind only RANKS a search: it never makes a code wrong for a
 * street ("Rua Paulista" typed for an Avenida Paulista code still fits).
 */

/**
 * The leading word that names the KIND of street, by each spelling, mapped to
 * the kind it spells: "Av." and "Avenida" are one kind, "Rua" and "Travessa"
 * are two. A kind word may also START a name ("Vila Rica", "Parque das
 * Flores"), so a street is read both ways ({@link readings}).
 */
const STREET_KINDS: ReadonlyMap<string, string> = new Map(
  Object.entries({
    rua: ['rua', 'r'],
    avenida: ['avenida', 'av', 'ave'],
    travessa: ['travessa', 'tv', 'trav'],
    alameda: ['alameda', 'al'],
    praca: ['praca', 'pca', 'pc'],
    estrada: ['estrada', 'estr', 'est'],
    rodovia: ['rodovia', 'rod'],
    largo: ['largo', 'lgo'],
    ladeira: ['ladeira', 'ld'],
    parque: ['parque', 'pq', 'pque'],
    viaduto: ['viaduto', 'vd'],
    ...Object.fromEntries(
      [
        'viela',
        'beco',
        'via',
        'passagem',
        'servidao',
        'vila',
        'quadra',
        'conjunto',
        'residencial',
        'ponte',
        'esplanada',
        'escadaria',
        'passarela',
        'marginal',
      ].map((kind) => [kind, [kind]]),
    ),
  }).flatMap(([kind, spellings]) => spellings.map((spelling): [string, string] => [spelling, kind])),
);

/**
 * Kinds that start real names often enough ("Viaduto do Chá", "Ponte Rasa",
 * "Parque das Flores") that the street search keeps them in its query.
 */
const NAME_KINDS: ReadonlySet<string> = new Set([
  'parque',
  'viaduto',
  'ponte',
  'esplanada',
  'escadaria',
  'passarela',
  'marginal',
]);

/** Lower case, no accents, words of letters and digits only. */
function words(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((word) => word !== '');
}

/**
 * One way of reading a street: its kind ("rua", "avenida"…, `null` for none)
 * and its name as a key. `literal` is the reading that keeps a leading kind
 * word as part of the name ("vila rica" for "Vila Rica").
 */
interface Reading {
  readonly kind: string | null;
  readonly name: string;
  readonly literal: boolean;
}

/**
 * Every reading of a street: with a leading kind word, as that kind and the
 * name after it ("Alameda Santos" is an alameda named "Santos") AND as a name
 * that starts with the word (a "Rua Alameda Santos" typed without its "Rua").
 * With none, the words as they are.
 */
function readings(street: string): Reading[] {
  const parts = words(street);
  const kind = parts.length > 1 ? (STREET_KINDS.get(parts[0] ?? '') ?? null) : null;
  const whole: Reading = { kind: null, name: parts.join(' '), literal: kind !== null };
  return kind === null ? [whole] : [{ kind, name: parts.slice(1).join(' '), literal: false }, whole];
}

/** A town as two spellings of it compare: case and accents do not count. */
export function townKey(town: string): string {
  return words(town).join(' ');
}

/**
 * The street as the provider is searched for it: the name without its kind
 * ("Dom Pedro II" for "Rua Dom Pedro II"), so an "Av." typed for an "Avenida"
 * stored still finds it. A kind that starts names stays in ("Viaduto do Chá"
 * is never searched as "do Chá"). Accents kept: the provider reads them.
 */
export function streetQuery(street: string): string {
  const trimmed = street.trim().replace(/\s+/gu, ' ');
  const [first, ...rest] = trimmed.split(' ');
  const kind = STREET_KINDS.get(words(first ?? '').join(''));
  if (rest.length > 0 && kind !== undefined && !NAME_KINDS.has(kind)) return rest.join(' ');
  return trimmed;
}

/** Two street names (keys) are one: equal, or one the whole tail of the other ("Brigadeiro Faria Lima" and "Faria Lima"). */
function sameName(a: string, b: string): boolean {
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= 4 && (longer.endsWith(` ${shorter}`) || longer.startsWith(`${shorter} `));
}

/** Two readings name one street by name: a literal reading only by the exact name, never by a tail. */
function namesMatch(x: Reading, y: Reading): boolean {
  return x.literal || y.literal ? x.name === y.name : sameName(x.name, y.name);
}

/**
 * Two streets as typed or stored are the same street, kind and all: the same
 * name, and the same kind where both name one. A kind left out ("Dom Pedro
 * II") fits any; two named kinds that differ do not: a "Travessa Dom Pedro
 * II" is listed apart from the "Rua Dom Pedro II" typed.
 */
export function sameStreet(a: string, b: string): boolean {
  const theirs = readings(b);
  return readings(a).some((x) =>
    theirs.some((y) => (x.kind === null || y.kind === null || x.kind === y.kind) && namesMatch(x, y)),
  );
}

/**
 * Two streets are the same street by their WHOLE names: {@link sameStreet}
 * without the tail reading, so a street the typed one is only the tail of
 * ("Rua Flor da Aurora" for "Rua da Aurora") is another street. What a lone
 * candidate must be to be taken without asking.
 */
export function sameStreetExactly(a: string, b: string): boolean {
  const theirs = readings(b);
  return readings(a).some((x) =>
    theirs.some((y) => (x.kind === null || y.kind === null || x.kind === y.kind) && x.name === y.name),
  );
}

/**
 * The candidates of a street search with the typed street's own first: a
 * provider answers "Dom Pedro II" with every street of that name (the Parque,
 * the Travessa) in its own order. Stable: each half keeps that order. A
 * candidate that names no street (a town's single code) counts as the typed
 * street's own.
 */
export function rankByStreet<T extends { readonly street: string | null }>(candidates: readonly T[], typed: string): T[] {
  const fits = (candidate: T): boolean => candidate.street === null || sameStreet(candidate.street, typed);
  return [...candidates.filter(fits), ...candidates.filter((candidate) => !fits(candidate))];
}

/**
 * A street as the doubt compares it: its words, split on any character that
 * is not a letter or a digit ("Av.Brasil" is "av brasil"), a leading kind
 * dropped unless it starts names ("Ponte Nova" stays whole).
 */
function doubtKey(street: string): string {
  const parts = words(street);
  const kind = parts.length > 1 ? STREET_KINDS.get(parts[0] ?? '') : undefined;
  return (kind !== undefined && !NAME_KINDS.has(kind) ? parts.slice(1) : parts).join(' ');
}

/** The place a postal code names, or the form holds: each part `null` or blank when it names none. */
export interface PlaceParts {
  readonly street: string | null;
  readonly city: string | null;
  readonly state: string | null;
}

/**
 * Whether a postal code's own street and town fit what the form holds. Only
 * what both sides name is compared: a code that names no street, or a form
 * with no town typed, is no conflict. The street is judged by its NAME alone:
 * a kind that differs ("Rua Paulista" for an "Avenida Paulista" code) never
 * raises a doubt. The number and the neighbourhood are not compared.
 */
export function postalCodeFitsPlace(code: PlaceParts, typed: PlaceParts): boolean {
  return streetFits(code.street, typed.street) && townFits(code.city, typed.city) && stateFits(code.state, typed.state);
}

function streetFits(code: string | null, typed: string | null): boolean {
  const key = doubtKey(typed?.trim() ?? '');
  return !code || key === '' || sameName(doubtKey(code), key);
}

function townFits(code: string | null, typed: string | null): boolean {
  const name = typed?.trim() ?? '';
  return !code || name === '' || townKey(code) === townKey(name);
}

function stateFits(code: string | null, typed: string | null): boolean {
  const name = typed?.trim() ?? '';
  return !code || name === '' || code.toUpperCase() === name.toUpperCase();
}
