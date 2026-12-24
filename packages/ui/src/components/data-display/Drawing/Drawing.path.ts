/**
 * Path data as `react-native-svg`'s Android `PathParser` reads it. That parser
 * throws on what it cannot read, on the UI thread, past every JS catch; so the
 * text is read here first, the same way, and cut where it would throw. A browser
 * draws a path up to its first error too.
 */

/** Numbers each command takes, in order; `f` is an arc's one-digit flag. */
const ARGUMENTS: Record<string, string> = {
  m: 'nn',
  l: 'nn',
  t: 'nn',
  h: 'n',
  v: 'n',
  c: 'nnnnnn',
  s: 'nnnn',
  q: 'nnnn',
  a: 'nnnffnn',
  z: '',
};
const SPACE = /[\t\n\v\f\r ]*/y;
const NUMBER = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;

/** Where `pattern` matching at `at` ends, or -1. */
function after(pattern: RegExp, text: string, at: number): number {
  pattern.lastIndex = at;
  return pattern.test(text) ? pattern.lastIndex : -1;
}

/** The end of one number and the comma after it, or -1. */
function readNumber(d: string, at: number): number {
  const start = after(SPACE, d, at);
  const end = after(NUMBER, d, start);
  // A number too large for a float is refused as well.
  if (end < 0 || !Number.isFinite(Math.fround(Number(d.slice(start, end))))) return -1;
  const separator = after(SPACE, d, end);
  return d[separator] === ',' ? separator + 1 : separator;
}

/** The end of an arc flag: a comma is taken only when it touches the digit. */
function readFlag(d: string, at: number): number {
  const start = after(SPACE, d, at);
  if (d[start] !== '0' && d[start] !== '1') return -1;
  return after(SPACE, d, d[start + 1] === ',' ? start + 2 : start + 1);
}

/** The end of a command's arguments, or -1 when one of them cannot be read. */
function readArguments(d: string, at: number, kinds: string): number {
  let end = at;
  for (const kind of kinds) {
    end = kind === 'f' ? readFlag(d, end) : readNumber(d, end);
    if (end < 0) break;
  }
  return end;
}

/** The command at `at`: a written letter, or the last one repeated by bare numbers. */
function commandAt(d: string, at: number, previous: string): { name: string; from: number } | null {
  const letter = d.charAt(at);
  if (Object.hasOwn(ARGUMENTS, letter.toLowerCase())) return { name: letter, from: at + 1 };
  // Numbers after a `z` have no command to repeat.
  if (previous === '' || previous.toLowerCase() === 'z' || !/[\d.+-]/.test(letter)) return null;
  return { name: previous, from: at };
}

/** `d` up to the first thing the device's parser would throw on. */
export function readablePath(d: string): string {
  // The one valid spelling the parser refuses: a space between an arc flag and its comma.
  // Tried only where a run starts: tried at each space of a long run, it is quadratic.
  const text = d.replace(/(?<![\t\n\f\r ])[\t\n\f\r ]+,/g, ',');
  let end = 0;
  let previous = '';
  for (let at = after(SPACE, text, 0); at < text.length; at = after(SPACE, text, end)) {
    const command = commandAt(text, at, previous);
    if (command === null || (previous === '' && command.name.toLowerCase() !== 'm')) break;
    const next = readArguments(text, command.from, ARGUMENTS[command.name.toLowerCase()] ?? '');
    if (next < 0) break;
    end = next;
    previous = command.name;
  }
  return text.slice(0, end);
}

/** The whole `x y` pairs a polygon's or a polyline's `points` starts with. */
export function readablePoints(points: string): string {
  const numbers: string[] = [];
  let at = after(SPACE, points, 0);
  while (at < points.length) {
    const end = after(NUMBER, points, at);
    if (end < 0 || !Number.isFinite(Math.fround(Number(points.slice(at, end))))) break;
    numbers.push(points.slice(at, end));
    at = after(SPACE, points, end);
    if (points[at] === ',') at = after(SPACE, points, at + 1);
  }
  return numbers.slice(0, numbers.length - (numbers.length % 2)).join(' ');
}
