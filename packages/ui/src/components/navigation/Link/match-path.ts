/**
 * A PATH PATTERN, MATCHED AS REACT-ROUTER MATCHES IT.
 *
 * A screen that asks "is this address one of mine?" (which layer of a stack a
 * pathname opens, which section it is under) reads the pattern the host's routes
 * declare. On the web that used to be react-router's own `matchPath`; this is
 * the same matcher with no router behind it, so the screen runs on a device
 * too. Pure string work: no DOM, no react-native, one module for both builds.
 *
 * The semantics are react-router 7's: a leading `/` is implied and trailing
 * slashes on either side are ignored; `:name` takes one segment, `:name?` may
 * be absent; a trailing `/*` takes the rest as the `*` param; letters match in
 * any case unless `caseSensitive`; `end` (the default) matches the whole
 * pathname, `end: false` its start, on a segment boundary. A param keeps its
 * value as the pathname spells it, except `%2F`, which reads as `/`.
 *
 * One deliberate difference: an optional static segment (`/a?/:b`) does not
 * shift the params. react-router 7.18 captures the segment and hands it to the
 * next param (`/a/x` reads `b: "/a"`); here `/a/x` and `/x` both read `b: "x"`.
 */

/** A pattern with its options. A bare string is `{ path, end: true, caseSensitive: false }`. */
export interface PathPattern {
  /** `/:storeSlug/orders/:orderId`, as the host's route declares it. */
  readonly path: string;
  /** The whole pathname must match (default), or `false`: only its start, ending on a segment boundary. */
  readonly end?: boolean;
  /** Letters match in case. Default `false`, as react-router's. */
  readonly caseSensitive?: boolean;
}

/** What a match found: the pattern's params, and the part of the pathname it matched. */
export interface PathMatch {
  /** Each `:name` (and `*`); an optional param the pathname leaves out is `undefined`. */
  readonly params: Readonly<Record<string, string | undefined>>;
  /** The pathname, or with `end: false` the start of it, that matched. */
  readonly pathname: string;
}

interface PatternParam {
  readonly name: string;
  readonly optional: boolean;
}

/** react-router's guard: each optional segment doubles the ways a pattern can match. */
const MAX_OPTIONAL_SEGMENTS = 12;

/** Matches `pathname` against `pattern`: its params and matched part, or `null` when it does not match. */
export function matchPath(pattern: PathPattern | string, pathname: string): PathMatch | null {
  const { path, end = true, caseSensitive = false } = typeof pattern === 'string' ? { path: pattern } : pattern;
  if (path.split('?').length - 1 > MAX_OPTIONAL_SEGMENTS) {
    throw new Error(`Path pattern ${JSON.stringify(path)} exceeds the limit of ${MAX_OPTIONAL_SEGMENTS} optional segments.`);
  }
  const { matcher, params } = compilePattern(path, caseSensitive, end);
  const found = matcher.exec(pathname);
  if (found === null) return null;
  const values: Record<string, string | undefined> = {};
  params.forEach(({ name, optional }, index) => {
    const value = found[index + 1];
    values[name] = optional && !value ? undefined : (value ?? '').replace(/%2F/g, '/');
  });
  return { params: values, pathname: found[0] };
}

function compilePattern(path: string, caseSensitive: boolean, end: boolean): { matcher: RegExp; params: PatternParam[] } {
  const params: PatternParam[] = [];
  const segments = path
    .replace(/\/*\*?$/, '')
    .replace(/^\/*/, '/')
    .replace(/[\\.*+^${}|()[\]]/g, '\\$&')
    .replace(/\/:([\w-]+)(\?)?/g, (whole: string, name: string, optional: string | undefined, at: number, all: string) => {
      params.push({ name, optional: optional !== undefined });
      if (optional === undefined) return '/([^\\/]+)';
      const next = all.charAt(at + whole.length);
      return next !== '' && next !== '/' ? '/([^\\/]*)' : '(?:/([^\\/]*))?';
    })
    .replace(/\/([\w-]+)\?(\/|$)/g, '(?:/$1)?$2');
  return { matcher: new RegExp(`^${segments}${patternTail(path, end, params)}`, caseSensitive ? undefined : 'i'), params };
}

/** What follows the segments: the splat, the end of the pathname, or a segment boundary. */
function patternTail(path: string, end: boolean, params: PatternParam[]): string {
  if (path.endsWith('*')) {
    params.push({ name: '*', optional: false });
    return path === '*' || path === '/*' ? '(.*)$' : '(?:\\/(.+)|\\/*)$';
  }
  if (end) return '\\/*$';
  return path === '' || path === '/' ? '' : '(?:(?=\\/|$))';
}
