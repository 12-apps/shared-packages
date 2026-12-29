// The PURE half of `scripts/contrast-compare.mjs`: what a change of colour is
// worth. No I/O here, so `scripts/contrast-compare-selftest.mjs` can hold every
// rule against fixtures.

/** Two readings this close are the same reading: a pixel rounds to 1/255. */
const TOLERANCE = 0.02;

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
export function minimumFor(item, minimum) {
  if (item.kind !== "text" && !item.word) return minimum.nonText;
  return item.large ? minimum.large : minimum.text;
}

/**
 * B against A. `below-min`: it reads lower and under the number, or A held its
 * number and B, by however little, does not hold its own (a word made smaller
 * has a higher one). `lost-headroom`: A held the number and B reads lower at all.
 */
export function verdict(a, b, minimum, minimumOfA = minimum) {
  if (a >= minimumOfA && b < minimum) return "below-min";
  if (b >= a - TOLERANCE) return "ok";
  return b < minimum ? "below-min" : "lost-headroom";
}

/** Properties a contrast reading can cover. The rest is painted another way, not another colour. */
const COLOURS = new Set(["ink", "background", "fill", "stroke", "borderTop", "borderRight", "borderBottom", "borderLeft", "outline"]);
/** Values that carry colours inside a form: the form decides. */
const FORMS = new Set(["shadow", "decoration", "textShadow", "stop"]);

const COLOUR = /(?:rgba?|color|oklch|oklab|lch|lab|hwb|hsla?)\([^)]*\)/g;

/** The alpha of a computed colour: after the slash, or the fourth part between commas. */
const alphaOf = (colour) => {
  const alpha = /\/\s*([^\s)]+)\s*\)$/.exec(colour)?.[1] ?? /^[a-z]+\((?:[^,]+,){3}([^,)]+)\)$/.exec(colour)?.[1] ?? "1";
  return alpha.endsWith("%") ? Number.parseFloat(alpha) / 100 : Number(alpha);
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
        return { at: [a?.at, b?.at], tag, name: words, property: name, ...values, colourOnly: onlyColour(name, values.a, values.b) };
      });
  });
}

/** Both sides read, and in the same manner: from the pixels, or from the styles where no pixel shows a word. */
const readAlike = (a, b) => !a.problem && !b.problem && Boolean(a.reckoned) === Boolean(b.reckoned);
/** A thing of many tones on a ground that moved: at most its strongest tone was read, and another can have become unreadable. */
const tonesUnread = (a, b) => !a.problem && !b.problem && (a.grounds ?? b.grounds) !== undefined && a.grounds !== b.grounds;
/** A drawn shape of another colour that another shape meets: it was read against the page, and can have taken the other's colour. */
const crowdedUnread = (a, b) => !a.problem && !b.problem && Boolean(a.crowded || b.crowded) && a.ink !== b.ink;
/** What a pair was read for and does not say, as the reason it is told as unread; undefined when it says all. */
function untold(a, b) {
  if (!readAlike(a, b)) return `A: ${saysOf(a)}; B: ${saysOf(b)}`;
  if (tonesUnread(a, b)) return "its ground moved, and not every tone of it is read";
  return crowdedUnread(a, b) ? "its colour moved where another shape meets it, and it is read against the page alone" : undefined;
}
const saysOf = (item) => item.problem ?? (item.reckoned ? "no pixel shows it" : "read");

/** The point of a line or a fill that fell the lowest under the number, each against the same point of A. */
function lostPoint(a, b, minimum, minimumOfA) {
  const before = new Map(a.points?.map((point) => [point.place, point]));
  return b.points
    ?.map((point) => [before.get(point.place), point])
    .filter(([was, is]) => was && verdict(was.ratio, is.ratio, minimum, minimumOfA) === "below-min")
    .sort(([, one], [, other]) => one.ratio - other.ratio)[0];
}

/** What a pair of readings is worth: the whole of it, or the side that was lost where the whole hides it. */
function worth(a, b, declared) {
  const [minimum, minimumOfA] = [minimumFor(b, declared), minimumFor(a, declared)];
  const found = verdict(a.ratio, b.ratio, minimum, minimumOfA);
  const lost = found === "below-min" ? undefined : lostPoint(a, b, minimum, minimumOfA);
  if (lost) return { a: side(lost[0]), b: side(lost[1]), where: lost[1].side, minimum, verdict: "below-min" };
  if (found === "ok" && a.ink === b.ink && a.ground === b.ground) return null;
  return { a: side(a), b: side(b), minimum, verdict: found };
}

/**
 * The readings of one scene on both sides: the contrast of each word, icon,
 * edge or mark whose colour or ground differs, what could not be read on both,
 * and what only one side has. `covers` says whether one pair of readings speaks
 * for a change of a property of an element: the same pair on both sides, and one
 * that saw the change. An ink read the same on both never looked at what changed.
 */
export function judge(readA, readB, declared) {
  const { pairs, onlyA, onlyB } = pair(readA, readB, (item) => `${item.kind}|${item.part ?? ""}|${item.tag}|${item.name}`);
  const judged = [];
  const unread = [];
  const covered = [new Map(), new Map()];
  pairs.forEach((both, index) => {
    const [a, b] = both;
    const { kind, name, tag } = b;
    const why = untold(a, b);
    if (why) unread.push({ kind, name, tag, why });
    if (readAlike(a, b) && !crowdedUnread(a, b) && a.ink !== b.ink) both.forEach((item, i) => item.covers?.forEach((token) => covered[i].set(token, index)));
    if (a.problem || b.problem || kind === "picture") return;
    const found = worth(a, b, declared);
    if (found) judged.push({ kind, tag, name, off: b.off, ...found });
  });
  const covers = (at, property) => {
    const [a, b] = covered.map((side, i) => side.get(`${at[i]}|${property}`));
    return a !== undefined && a === b;
  };
  return { judged, unread, oneSided: [...onlyA.map((item) => ({ ...item, side: "A" })), ...onlyB.map((item) => ({ ...item, side: "B" }))], covers };
}

/** One scene on both sides. A change of colour is `covered` only by a reading of that very paint on both. */
export function compareScene(a, b, declared) {
  const { covers, ...findings } = judge(a.read, b.read, declared);
  const painted = paintedDifferences(a.rows, b.rows).map(({ at, colourOnly, ...one }) => ({ ...one, covered: colourOnly && covers(at, one.property) }));
  return { ...findings, painted };
}

/** Rounded down, so that a contrast under the number is never shown as holding it. */
const side = ({ ink, ground, ratio: reads }) => ({ ink, ground, ratio: Math.floor(reads * 100) / 100 });

const glob = (pattern) => new RegExp(`^${pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);

const FIELDS = ["platform", "story", "state", "theme", "what"];

/** The entry as it is used, or an error that says what is wrong with it. */
function readyEntry(entry, index) {
  const refuse = (why) => {
    throw new Error(`known entry ${index + 1} ${why}`);
  };
  const strange = Object.keys(entry).find((field) => field !== "reason" && !FIELDS.includes(field));
  if (strange) refuse(`has a field "${strange}"; the fields are ${FIELDS.join(", ")} and reason`);
  const empty = Object.keys(entry).find((field) => typeof entry[field] !== "string" || !entry[field].trim());
  if (empty) refuse(`has a "${empty}" that is no text`);
  if (!entry.reason) refuse("states no reason");
  if (!entry.story && !entry.what) refuse("names neither a story nor what it is about");
  return { entry, tests: FIELDS.filter((field) => entry[field]).map((field) => [field, glob(entry[field])]), count: 0 };
}

/** A reader of the stated list: gives the reason an entry states for a finding, or undefined, and counts what each covered. */
export function statedReasons(entries) {
  if (!Array.isArray(entries)) throw new Error("the known entries are not a list");
  const ready = entries.map(readyEntry);
  return {
    reasonFor(finding) {
      const hit = ready.find(({ tests }) => tests.every(([field, test]) => test.test(finding[field] ?? "")));
      if (hit) hit.count += 1;
      return hit?.entry.reason;
    },
    covered: () => ready.map(({ entry, count }) => ({ entry, count })),
  };
}
