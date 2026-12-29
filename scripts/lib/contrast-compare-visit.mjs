// One story of `scripts/contrast-compare.mjs`, open on both sides at once: every
// state, every theme, and the pictures of the scenes that are not the same.
import { decode, readItems } from "./contrast-compare-pixels.mjs";
import { compareScene, pair } from "./contrast-compare-verdict.mjs";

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

async function shoot(side, height) {
  const { width } = side.page.viewportSize();
  const shot = await side.cdp.send("Page.captureScreenshot", {
    format: "png",
    optimizeForSpeed: true,
    captureBeyondViewport: height > side.page.viewportSize().height,
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  return decode(Buffer.from(shot.data, "base64"));
}

/** The scene as it is, then without its words, its icons and what `::before` draws. */
async function readScene(side) {
  const [items, height] = [await side.call("items"), await side.call("extent")];
  const shots = { full: await shoot(side, height) };
  const views = [["noWords", true, false, false], ["noIcons", true, true, false]];
  if (items.some(({ kind }) => kind === "pseudo")) views.push(["noPseudo", true, true, true]);
  for (const [name, ...hidden] of views) {
    await side.call("hide", ...hidden);
    shots[name] = await shoot(side, height);
  }
  await side.call("hide", false, false, false);
  return { rows: await side.call("rows"), read: readItems(items, shots) };
}

/** What a side threw: each text once, whole and on one line, in an order that is not the one they came in. */
const thrownBy = (errors) => [...new Set(errors.map((text) => text.replace(/\s+/g, " ").trim()))].toSorted().join(" | ");

/** Visits one story on both sides and hands each finding to `sink`. */
export class Visit {
  constructor({ sides, themes, states, sink }) {
    Object.assign(this, { sides, themes, states, sink });
  }

  both(run) {
    return Promise.all(this.sides.map(run));
  }

  unread(state, why, more = {}) {
    this.sink.unread({ ...this.scene, state, why, ...more });
    return false;
  }

  /**
   * Whether the scene can be read. A story that threw the very same on both
   * sides is told, once a mount, and read on: a reason can cover it. Any other
   * throw is a fault, with what each side threw.
   */
  sound(state, errors) {
    if (errors.every((list) => list.length === 0)) return true;
    const [byA, byB] = errors.map(thrownBy);
    if (byA !== byB) {
      const sides = [byA && `on A: ${byA}`, byB && `on B: ${byB}`].filter(Boolean).join("; ");
      return this.unread(state, `threw ${sides}`, { fault: true });
    }
    if (this.told !== byA) this.unread(state, `threw the same on A and B: ${byA}`);
    this.told = byA;
    return true;
  }

  async mount(state) {
    this.told = null;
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
      if (a.painted === 0 || b.painted === 0) return this.unread(state, `painted nothing on ${[a.painted === 0 && "A", b.painted === 0 && "B"].filter(Boolean).join(" and ")}`, { theme: theme.name });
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
    const minimum = await this.sides[1].call("minimum");
    const place = { ...this.scene, state, theme: theme.name };
    const { painted, judged, unread, oneSided } = compareScene(a, b, minimum);
    this.sink.pictured();
    // A thing moved, or a side was still on its way when the scene was hashed. Counted, so it is never in silence.
    if ([painted, judged, unread, oneSided].every((list) => list.length === 0)) return void this.sink.late();
    for (const one of painted) this.sink.painted({ ...place, ...one });
    for (const one of judged) this.sink.contrast({ ...place, ...one });
    for (const { why, kind, name, tag } of unread) this.sink.unread({ ...place, why, what: `${kind} <${tag}> "${name}"` });
    for (const one of oneSided) this.oneSided(place, one);
  }

  oneSided(place, { kind, tag, name, side, ink, ground }) {
    const what = `${kind} <${tag}> "${name}"`;
    if (kind === "text" || kind === "icon") this.sink.unread({ ...place, why: `on ${side} only`, what });
    else this.sink.painted({ ...place, tag, name, property: `${kind} on ${side} only`, [side.toLowerCase()]: ink ? `${ink} on ${ground}` : "unread", covered: false });
  }

  async forced(state) {
    if (!(await this.mount(state))) return false;
    const marked = await this.both((side) => side.call("mark"));
    if (marked[0] !== marked[1]) this.unread(state, `${marked[0]} controls on A, ${marked[1]} on B`);
    if (marked[0] + marked[1] === 0) return false;
    const missed = await this.both((side) => force(side, state));
    if (missed[0] + missed[1] > 0) this.unread(state, `not reached on ${missed[0]} controls of A, ${missed[1]} of B`);
    const acted = await this.both((side) => side.call("act", state));
    if (this.sound(state, acted.map(({ errors }) => errors))) await this.themesOf(state);
    return true;
  }

  /**
   * Clicks each control both sides have, by its place or by its name. A twin,
   * the same kind painted the same, is clicked once a story: in the next one
   * the same button opens something else.
   */
  async clicks() {
    if (!(await this.mount("click"))) return;
    const { pairs, onlyA, onlyB } = pair(...(await this.both((side) => side.call("controls"))), ({ name }) => name);
    for (const [list, side] of [[onlyA, "A"], [onlyB, "B"]]) {
      list.forEach(({ name, at }) => this.unread(`click ${name || at}`, `the control is on ${side} only`));
    }
    const clicked = new Set();
    for (const both of pairs) {
      const like = both.map((control) => control.like).join(" and ");
      if (clicked.has(like)) {
        this.sink.sameControl();
        continue;
      }
      clicked.add(like);
      if (!(await this.click(both))) return;
    }
  }

  async click(both) {
    const state = `click ${both[0].name || both[0].at}`;
    if (!(await this.mount(state))) return false;
    const acted = await this.both((side, i) => side.call("act", "click", both[i].at));
    const gone = ["A", "B"].filter((_, i) => !acted[i].done);
    if (gone.length > 0) this.unread(state, `the control was gone on ${gone.join(" and ")}`);
    else if (this.sound(state, acted.map(({ errors }) => errors))) await this.themesOf(state);
    return true;
  }

  /** Says whether the story was read at rest, in one theme at least. */
  async run(file, name) {
    Object.assign(this, { file, name, scene: { scene: name } });
    this.atRest = new Map();
    if (!(await this.mount("rest"))) return false;
    await this.themesOf("rest");
    await this.otherStates();
    return this.atRest.size > 0;
  }

  async otherStates() {
    for (const state of ["hover", "focus", "pressed"]) {
      if (this.states.includes(state) && !(await this.forced(state))) return;
    }
    if (this.states.includes("click")) await this.clicks();
  }
}
