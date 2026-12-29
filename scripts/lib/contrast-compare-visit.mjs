// One story of `scripts/contrast-compare.mjs`, open on both sides at once: every
// state, every theme, and the pictures of the scenes that are not the same.
import { decode, frameOf, readItems } from "./contrast-compare-pixels.mjs";
import { judge, paintedDifferences } from "./contrast-compare-verdict.mjs";

export const STATES = ["rest", "hover", "focus", "pressed", "click"];
const FORCED = { hover: ["hover"], focus: ["focus", "focus-visible", "focus-within"], pressed: ["hover", "active"] };
const LIMIT = 90_000;

/** A page that stopped answering is reported, never waited for. */
async function within(promise, what) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer in ${LIMIT / 1000} s: ${what}`)), LIMIT);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** One side: a page and the calls it answers. */
export async function openSide(context, url) {
  const page = await context.newPage();
  await page.goto(url);
  const cdp = await context.newCDPSession(page);
  const call = (name, ...args) => within(page.evaluate(([method, given]) => window.contrastPage[method](...given), [name, args]), name);
  return { page, cdp, call };
}

/** A page keeps the rules of every story it has shown, and the browser reads them all again each time a state is forced. */
const MOST_RULES = 3000;
async function lighten({ page }) {
  const rules = await page.evaluate(() => [...document.styleSheets].reduce((sum, sheet) => sum + sheet.cssRules.length, 0));
  if (rules > MOST_RULES) await page.reload();
}

/** Force the browser's pseudo-classes on every marked control; says how many did not take. */
async function force(side, state) {
  await side.cdp.send("DOM.enable");
  await side.cdp.send("CSS.enable");
  const { root } = await side.cdp.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await side.cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-cc-control]" });
  await Promise.all(nodeIds.map((nodeId) => side.cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: FORCED[state] })));
  const missed = await side.page.evaluate(
    (name) => [...document.querySelectorAll("[data-cc-control]")].filter((el) => !el.matches(`:${name}`)).length,
    FORCED[state].at(-1),
  );
  return missed;
}

async function shoot(side, [left, top, width, height]) {
  const shot = await side.cdp.send("Page.captureScreenshot", {
    format: "png",
    optimizeForSpeed: true,
    captureBeyondViewport: top + height > side.page.viewportSize().height,
    clip: { x: left, y: top, width, height, scale: 1 },
  });
  return { ...decode(Buffer.from(shot.data, "base64")), left, top };
}

/** The scene as it is, then without its words, its icons and what `::before` draws. */
async function shootLayers(side, items, frame) {
  const shots = { full: await shoot(side, frame) };
  const views = [["noWords", true, false, false]];
  if (items.some(({ kind }) => kind !== "text")) views.push(["noIcons", true, true, false]);
  if (items.some(({ kind }) => kind === "pseudo")) views.push(["noPseudo", true, true, true]);
  for (const [name, ...hidden] of views) {
    await side.call("hide", ...hidden);
    shots[name] = await shoot(side, frame);
  }
  await side.call("hide", false, false, false);
  return shots;
}

async function readScene(side) {
  const [items, height] = [await side.call("items"), await side.call("extent")];
  const shots = await shootLayers(side, items, [0, 0, side.page.viewportSize().width, height]);
  return { rows: await side.call("rows"), read: readItems(items, shots) };
}

/** The words and icons of a scene a reader can see, read from a picture no larger than they are. */
export async function readSeen(side) {
  const [all, height] = [await side.call("items"), await side.call("extent")];
  const steady = (item) => ({ ...item, steady: true, inks: item.kind === "icon" ? item.inks : [item], rect: item.seenRect ?? item.rect, veil: item.cover.veil, measured: item.odd || item.cover.drawn });
  const shown = all.filter(({ kind, cover }) => (kind === "text" || kind === "icon") && !cover.hidden);
  const items = shown.filter(({ stand }) => !stand.photo).map(steady);
  const frame = frameOf(items, side.page.viewportSize().width, height);
  const covered = all.filter(({ cover }) => cover?.hidden).length;
  return { covered, photo: shown.length - items.length, read: frame ? readItems(items, await shootLayers(side, items, frame)) : [] };
}

/** Visits one story on both sides and hands each finding to `sink`. */
export class Visit {
  constructor({ sides, themes, states, clicked, sink }) {
    Object.assign(this, { sides, themes, states, clicked, sink });
  }

  both(run) {
    return Promise.all(this.sides.map(run));
  }

  unread(state, why, more = {}) {
    this.sink.unread({ ...this.scene, state, why, ...more });
    return false;
  }

  sound(state, errors) {
    const first = errors.map((list) => list[0]);
    const threw = first.findLast(Boolean);
    if (!threw) return true;
    const where = first.flatMap((error, i) => (error ? ["AB"[i]] : []));
    return this.unread(state, `threw on ${where.join(" and ")}: ${threw.split("\n")[0].slice(0, 200)}`);
  }

  async mount(state) {
    // Ends what was forced. Left on, the CSS domain also reads the whole sheet again at each rule a story adds.
    await this.both((side) => side.cdp.send("CSS.disable"));
    return this.sound(state, await this.both((side) => side.call("mount", this.file, this.name, this.themes[0])));
  }

  /** Reads a scene in every theme, in place, then pictures the themes that differ. */
  async themesOf(state) {
    const reads = await this.both((side) => side.call("sweep", this.themes));
    const differ = this.themes.filter((theme, i) => {
      const [a, b] = reads.map((side) => side[i]);
      if (!this.sound(state, [a.errors, b.errors])) return false;
      if (a.painted === 0 || b.painted === 0) return this.unread(state, `painted nothing on ${a.painted === 0 ? "A" : "B"}`, { theme: theme.name });
      this.sink.scene(state, a.painted);
      if (state === "rest") this.atRest.set(theme.name, a.hash + b.hash);
      else if (this.atRest.get(theme.name) === a.hash + b.hash) return false;
      return a.hash !== b.hash;
    });
    for (const theme of differ) await this.compare(state, theme);
  }

  async compare(state, theme) {
    await this.both((side) => side.call("theme", theme));
    const [a, b] = await this.both(readScene);
    const minimum = await this.sides[1].call("minimum", theme);
    const place = { ...this.scene, state, theme: theme.name };
    const differences = paintedDifferences(a.rows, b.rows);
    // Two paintings a moment ago, one now: a side was still on its way. Counted, so it is never in silence.
    if (differences.length === 0) return void this.sink.late();
    this.sink.pictured();
    for (const one of differences) this.sink.painted({ ...place, ...one });
    const { judged, unread, oneSided } = judge(a.read, b.read, minimum);
    for (const one of judged) this.sink.contrast({ ...place, ...one });
    for (const { why, kind, name, tag } of unread) this.sink.unread({ ...place, why, what: `${kind} <${tag}> "${name}"` });
    for (const one of oneSided) this.oneSided(place, one);
  }

  oneSided(place, { kind, tag, name, side, ink, ground }) {
    const what = `${kind} <${tag}> "${name}"`;
    if (kind === "text" || kind === "icon") this.sink.unread({ ...place, why: `on ${side} only`, what });
    else this.sink.painted({ ...place, tag, name, property: `${kind} on ${side} only`, [side.toLowerCase()]: `${ink} on ${ground}`, colourOnly: false });
  }

  /** Hover starts from the story as rest left it; the others from a fresh one. */
  async forced(state) {
    if (state !== "hover" && !(await this.mount(state))) return false;
    const marked = await this.both((side) => side.call("mark"));
    const each = (counts) => counts.map((count, i) => `${count} on ${"AB"[i]}`).join(", ");
    if (new Set(marked).size > 1) this.unread(state, `controls: ${each(marked)}`);
    if (marked.every((count) => count === 0)) return false;
    const missed = await this.both((side) => force(side, state));
    if (missed.some(Boolean)) this.unread(state, `controls not reached: ${each(missed)}`);
    const acted = await this.both((side) => side.call("act", state));
    if (this.sound(state, acted.map(({ errors }) => errors))) await this.themesOf(state);
    return true;
  }

  async clicks(controls) {
    for (const control of controls) {
      if (this.clicked.has(control.like)) {
        this.sink.sameControl();
        continue;
      }
      this.clicked.add(control.like);
      const state = `click ${control.name}`;
      if (!this.untouched && !(await this.mount(state))) return;
      const acted = await this.both((side) => side.call("act", "click", control.at));
      if (!acted.every(({ done }) => done)) this.unread(state, "the control is on A only");
      else if (this.sound(state, acted.map(({ errors }) => errors))) await this.themesOf(state);
    }
  }

  /** Two trees are compared in every state of every story. */
  known() {
    return false;
  }

  async run(file, name) {
    this.untouched = false;
    Object.assign(this, { file, name, scene: { scene: name } });
    this.atRest = new Map();
    await this.both(lighten);
    if (!(await this.mount("rest"))) return;
    await this.themesOf("rest");
    const controls = this.states.includes("click") ? await this.sides[0].call("controls") : [];
    for (const state of (await this.known()) ? [] : ["hover", "focus", "pressed"]) {
      if (this.states.includes(state) && !(await this.forced(state))) return;
    }
    await this.clicks(controls);
  }
}
