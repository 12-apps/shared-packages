// The findings of `scripts/contrast-compare.mjs` gathered into its lists, and
// the verdict on the run. Pure: findings in, lines and an exit code out.
import { hex, ratio, statedReasons } from "./contrast-compare-verdict.mjs";

const folderOf = ({ story }) => story.split(" › ")[0].split("/").slice(0, -1).join("/").replace(/^components\//, "");
const VALUE = ({ ink, ground, ratio: reads }) => `${reads.toFixed(2)} (${ink} on ${ground})`;

/** Findings that say the same thing in the same folder, once, with every place they were seen. */
function gather(findings, textOf) {
  const groups = new Map();
  for (const finding of findings) {
    const key = `${finding.platform} ${folderOf(finding)}: ${textOf(finding)}`;
    const group = groups.get(key) ?? { text: key, count: 0, themes: new Set(), states: new Set(), example: finding.story };
    group.count += 1;
    if (finding.theme) group.themes.add(finding.theme);
    group.states.add(finding.state.split(" ")[0]);
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count)
    .map(({ text, count, themes, states, example }) => `  ${text}\n      ${count}x · ${[...states].join(", ")} · ${[...themes].join(", ") || "every theme"} · e.g. ${example.split("/").at(-1)}`);
}

const contrastText = (one) => `${one.kind} "${one.name}"${one.off ? " (disabled)" : ""}${one.where ? `, ${one.where.toLowerCase()} side` : ""} ${VALUE(one.a)} to ${VALUE(one.b)}, minimum ${one.minimum}`;
const paintedText = (one) => `<${one.tag}> ${one.property}: ${one.a ?? "nothing"} to ${one.b ?? "nothing"}`;
const unreadText = (one) => `${one.what ? `${one.what}: ` : ""}${one.why}`;

const rgb = (colour) => {
  const short = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(colour)?.[1];
  if (short) return [0, 1, 2].map((i) => Number.parseInt(short.length === 3 ? short[i].repeat(2) : short.slice(i * 2, i * 2 + 2), 16));
  const parts = /^rgba?\(([^)]+)\)$/.exec(colour)?.[1].split(/[ ,/]+/).map(Number);
  return parts && (parts[3] ?? 1) < 1 ? parts : parts?.slice(0, 3);
};

const onto = (colour, ground) => ground.map((part, i) => (colour[3] ?? 1) * colour[i] + (1 - (colour[3] ?? 1)) * part);

/** A role's contrast: an ink on its own fill, every other role on the page. */
function roleContrast(palette, role) {
  const ground = rgb(palette[role.replace(/\.contrastText$/, ".main")] ?? "");
  const page = rgb(palette["background.default"]);
  const under = role.endsWith(".contrastText") && ground ? onto(ground, page) : page;
  const colour = rgb(palette[role] ?? "");
  return colour ? ratio(onto(colour, under), under).toFixed(2) : "none";
}

const sameColour = (a, b) => String(rgb(a ?? "")) === String(rgb(b ?? ""));

/** Each colour of the theme that moves: role, scheme, old to new, contrast before to after. A role only B has moves nothing. */
export function movedColours(paletteA, paletteB, where) {
  return Object.keys(paletteA)
    .filter((role) => !sameColour(paletteA[role], paletteB[role]))
    .map((role) => `  ${where} ${role}: ${paletteA[role] ?? "none"} to ${paletteB[role] ?? "none"}, contrast ${roleContrast(paletteA, role)} to ${roleContrast(paletteB, role)}`);
}

const SECTIONS = [
  ["below-min", "FAIL · under the theme's number and lower than A", contrastText],
  ["lost-headroom", "FAIL · A held the theme's number and B reads lower", contrastText],
  ["fault", "FAIL · stopped, or threw on one side or otherwise than on the other, which no reason covers", unreadText],
  ["other", "To justify · painted another way, or a colour no reading covers", paintedText],
  ["unread", "To justify · not read", unreadText],
];

/** The list a finding goes to, and the text a reason is matched with where one can cover it. */
function listOf(finding) {
  if (finding.list === "contrast") return { name: finding.verdict };
  if (finding.fault) return { name: "fault" };
  if (finding.covered) return { name: "colour" };
  return finding.list === "unread" ? { name: "unread", what: unreadText(finding) } : { name: "other", what: paintedText(finding) };
}

/** The whole report. `failed` is the run's exit; `moved` is null when no palette was read. */
export function report({ findings, moved, known, count }) {
  const stated = statedReasons(known);
  const lists = { "below-min": [], "lost-headroom": [], fault: [], other: [], unread: [] };
  const passed = { ok: 0, colour: 0, stated: 0 };
  for (const finding of findings) {
    const { name, what } = listOf(finding);
    if (what && stated.reasonFor({ ...finding, what })) passed.stated += 1;
    else if (name in lists) lists[name].push(finding);
    else passed[name] += 1;
  }
  const judged = passed.ok + lists["below-min"].length + lists["lost-headroom"].length;
  const sections = SECTIONS.map(([name, title, textOf]) => [name, `${title}: ${lists[name].length}`, ...gather(lists[name], textOf)]);
  const failed = Object.values(lists).some((list) => list.length > 0);
  const lines = [
    moved ? `Default colours that move: ${moved.length}` : "Default colours: not read",
    ...(moved ?? []),
    ...sections.flatMap(([, title, ...rest]) => ["", title, ...rest]),
    "",
    ...stated.covered().map(({ entry, count: met }) => `${met ? `known entry, ${met} findings covered` : "known entry not met"}: ${JSON.stringify(entry)}`),
    `Read ${count.stories} stories, ${count.scenes} scenes, ${count.painted} painted parts; ${count.pictured} scenes differ and were pictured; ${count.late} of them read alike; ${judged} contrasts judged; ${passed.colour} changes of colour covered by a reading; ${passed.stated} findings have a stated reason; ${count.sameControl} controls not clicked, each the twin of one clicked in its story.`,
    failed ? "FAIL" : "PASS",
  ];
  return { lines, failed, lists };
}

/** Flat `role -> colour` of a theme's palette. */
export function flatPalette(palette, prefix = "") {
  return Object.assign(
    {},
    ...Object.entries(palette).map(([key, value]) => {
      if (value && typeof value === "object") return flatPalette(value, `${prefix}${key}.`);
      return typeof value === "string" && rgb(value) ? { [`${prefix}${key}`]: value.startsWith("#") ? hex(rgb(value)) : value } : {};
    }),
  );
}
