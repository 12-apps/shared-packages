// The PURE half of `scripts/contrast-compare.mjs`: what a change of colour is
// worth. No I/O here, so `scripts/contrast-compare-selftest.mjs` can hold every
// rule against fixtures.

/** Two readings this close are the same reading: a pixel rounds to 1/255. */
const TOLERANCE = 0.02;

const DEFAULT_MINIMUM = { text: 4.5, large: 3, nonText: 3 };

const channel = (value) => {
  const part = value / 255;
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
};

const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** The WCAG contrast of two opaque colours, each `[r, g, b]` in 0-255. */
export function ratio(one, other) {
  const [a, b] = [luminance(one), luminance(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export const hex = (colour) =>
  `#${colour
    .slice(0, 3)
    .map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, "0"))
    .join("")}`;

/** The number an item has to hold in a theme. */
export function minimumFor(item, declared = {}) {
  const minimum = { ...DEFAULT_MINIMUM, ...declared };
  if (item.kind !== "text") return minimum.nonText;
  return item.large ? minimum.large : minimum.text;
}

/**
 * B against A. `below-min`: it reads lower, and under the number.
 * `lost-headroom`: A held the number and B reads lower at all.
 */
export function verdict(a, b, minimum) {
  if (b >= a - TOLERANCE) return "ok";
  if (b < minimum) return "below-min";
  return a >= minimum ? "lost-headroom" : "ok";
}

/** Properties a contrast reading covers. The rest is painted another way, not another colour. */
const COLOURS = new Set(["ink", "background", "fill", "stroke", "borderTop", "borderRight", "borderBottom", "borderLeft", "outline"]);
/** Values that carry colours inside a form: the form decides. */
const FORMS = new Set(["shadow", "decoration", "textShadow", "stop"]);

const COLOUR = /(?:rgba?|color|oklch|oklab|hsla?)\([^)]*\)/g;

const alphaOf = (colour) => {
  const parts = colour.replace(/^[a-z]+\(|\)$/g, "").split(/[ ,/]+/).filter(Boolean);
  return parts.length > 3 && /^rgba?\(/.test(colour) ? Number(parts[3]) : 1;
};

const shapeOf = (value) => value.replace(COLOUR, (colour) => `<${alphaOf(colour)}>`);

/** Whether one painted value against another is only a colour (true) or another way of painting. */
export function onlyColour(property, a, b) {
  if (a === undefined || b === undefined) return false;
  if (COLOURS.has(property)) return property === "ink" || property.startsWith("border") || alphaOf(a) === alphaOf(b);
  return FORMS.has(property) && shapeOf(a) === shapeOf(b);
}

/** Pair two lists of elements: by their place in the tree, then by what they are and say. */
export function pair(listA, listB, keyOf) {
  const place = (one) => `${one.at}|${keyOf(one)}`;
  const byPlace = new Map(listB.map((one) => [place(one), one]));
  const pairs = [];
  const leftA = [];
  for (const one of listA) {
    const other = byPlace.get(place(one));
    if (other) {
      pairs.push([one, other]);
      byPlace.delete(place(one));
    } else leftA.push(one);
  }
  const waiting = Map.groupBy(byPlace.values(), keyOf);
  const onlyA = [];
  for (const one of leftA) {
    const other = waiting.get(keyOf(one))?.shift();
    if (other) pairs.push([one, other]);
    else onlyA.push(one);
  }
  return { pairs, onlyA, onlyB: [...waiting.values()].flat() };
}

/** Every painted property that differs between two readings of the same scene. */
export function paintedDifferences(rowsA, rowsB) {
  const { pairs, onlyA, onlyB } = pair(rowsA, rowsB, (row) => `${row.tag}|${row.name}`);
  const all = [...pairs, ...onlyA.map((row) => [row, null]), ...onlyB.map((row) => [null, row])];
  return all.flatMap(([a, b]) => {
    const names = new Set([...Object.keys(a?.paint ?? {}), ...Object.keys(b?.paint ?? {})]);
    return [...names]
      .filter((name) => a?.paint[name] !== b?.paint[name])
      .map((name) => {
        const values = { a: a?.paint[name], b: b?.paint[name] };
        const { tag, name: words } = a ?? b;
        return { tag, name: words, property: name, ...values, colourOnly: onlyColour(name, values.a, values.b) };
      });
  });
}

/**
 * The readings of one scene on both sides: the contrast of each word, icon,
 * edge or mark whose colour or ground differs, and what only one side has.
 */
export function judge(readA, readB, declared) {
  const { pairs, onlyA, onlyB } = pair(readA, readB, (item) => `${item.kind}|${item.tag}|${item.name}`);
  const judged = [];
  const unread = [];
  for (const [a, b] of pairs) {
    if (a.problem && b.problem && a.problem === b.problem && a.same === b.same) continue;
    if (a.problem || b.problem) {
      unread.push({ kind: b.kind, name: b.name, tag: b.tag, why: `A: ${a.problem ?? "read"}; B: ${b.problem ?? "read"}` });
      continue;
    }
    if (a.ink === b.ink && a.ground === b.ground) continue;
    const minimum = minimumFor(b, declared);
    judged.push({ kind: b.kind, tag: b.tag, name: b.name, off: b.off, a: side(a), b: side(b), minimum, verdict: verdict(a.ratio, b.ratio, minimum) });
  }
  return { judged, unread, oneSided: [...onlyA.map((item) => ({ ...item, side: "A" })), ...onlyB.map((item) => ({ ...item, side: "B" }))] };
}

const side = ({ ink, ground, ratio: reads }) => ({ ink, ground, ratio: Math.round(reads * 100) / 100 });

const glob = (pattern) => new RegExp(`^${pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);

const FIELDS = ["platform", "story", "state", "theme", "what"];

/** A reader of the stated list: gives the reason an entry states for a finding, or undefined. */
export function statedReasons(entries) {
  const ready = entries.map((entry, index) => {
    if (!entry.reason?.trim()) throw new Error(`known entry ${index + 1} states no reason`);
    if (!entry.story && !entry.what) throw new Error(`known entry ${index + 1} names neither a story nor what it is about`);
    return { entry, tests: FIELDS.filter((field) => entry[field]).map((field) => [field, glob(entry[field])]), used: false };
  });
  return {
    reasonFor(finding) {
      const hit = ready.find(({ tests }) => tests.every(([field, test]) => test.test(finding[field] ?? "")));
      if (hit) hit.used = true;
      return hit?.entry.reason;
    },
    unused: () => ready.filter(({ used }) => !used).map(({ entry }) => entry),
  };
}
