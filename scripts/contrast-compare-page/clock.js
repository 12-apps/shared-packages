// The page's time, stopped. Every timer and frame a story asks for waits until
// the reader moves the clock, so the two trees are read at the same instant of
// the same animation. Import it before anything else.
const START = Date.UTC(2026, 0, 14, 12, 0, 0);
const FRAME = 16;
const real = { frame: window.requestAnimationFrame.bind(window), Date: window.Date };
let now = 0;
let nextId = 1;
const queue = new Map();
const door = new MessageChannel();
const knocks = [];
door.port1.onmessage = () => knocks.shift()();
const knock = () => new Promise((resolve) => void (knocks.push(resolve), door.port2.postMessage(0)));

/** Lets React finish: it draws, then runs its effects, by messages the clock does not hold. */
async function turn() {
  await knock();
  await knock();
}

function add(run, wait, every) {
  const id = nextId;
  nextId += 1;
  queue.set(id, { run, at: now + Math.max(1, Number(wait) || 1), every });
  return id;
}

const drop = (id) => void queue.delete(id);

window.setTimeout = (run, wait, ...args) => add(() => (typeof run === "function" ? run(...args) : undefined), wait);
window.setInterval = (run, wait, ...args) => add(() => run(...args), wait, Math.max(1, Number(wait) || 1));
window.requestAnimationFrame = (run) => add(() => run(now), FRAME);
window.requestIdleCallback = (run) => add(() => run({ didTimeout: false, timeRemaining: () => 10 }), 1);
window.clearTimeout = drop;
window.clearInterval = drop;
window.cancelAnimationFrame = drop;
window.cancelIdleCallback = drop;
window.performance.now = () => now;

// A smooth scroll runs on the browser's own clock, not this one: it would move between two pictures.
const atOnce = (to) => (to?.behavior === "smooth" ? { ...to, behavior: "instant" } : to);
for (const [target, name] of [window, Element.prototype].flatMap((one) => ["scroll", "scrollTo", "scrollBy", "scrollIntoView"].map((name) => [one, name]))) {
  const scroll = target[name];
  if (scroll) target[name] = function (to, ...rest) {
    return scroll.call(this, atOnce(to), ...rest);
  };
}

class StoppedDate extends real.Date {
  constructor(...args) {
    if (args.length === 0) super(START + now);
    else super(...args);
  }
  static now() {
    return START + now;
  }
}
window.Date = StoppedDate;

/** A seeded `Math.random`, started again for each story. */
export function reseed() {
  let state = 0x2f6e2b1;
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
reseed();

/** Forget what the last story still had waiting. */
export const clearQueue = () => queue.clear();

function due(limit) {
  let first = null;
  for (const [id, entry] of queue) if (entry.at <= limit && (!first || entry.at < first.entry.at)) first = { id, entry };
  return first;
}

/** One real frame of the browser: layout, observers and paint happen here. */
const realFrame = () => new Promise((resolve) => real.frame(() => resolve()));

/** Move the clock, running what falls due in order. */
export async function tick(ms) {
  const end = now + ms;
  for (let hit = due(end); hit; hit = due(end)) {
    const { id, entry } = hit;
    now = Math.max(now, entry.at);
    if (entry.every) entry.at = now + entry.every;
    else queue.delete(id);
    try {
      entry.run();
    } catch (error) {
      window.dispatchEvent(new ErrorEvent("error", { error, message: String(error) }));
    }
    await Promise.resolve();
  }
  now = end;
}

/** Pictures still on their way, those no element shows included. */
const coming = new Set();
window.Image = class extends window.Image {
  constructor(...size) {
    super(...size);
    coming.add(this);
  }
};

function waiting() {
  for (const image of coming) if (image.complete) coming.delete(image);
  return coming.size > 0 || [...document.images].some((image) => !image.complete && image.loading !== "lazy") || document.fonts.status === "loading";
}

let changes = 0;
new MutationObserver((list) => void (changes += list.length)).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });

const ROUNDS = 30;
const PATIENCE = 2000;

/**
 * Waits for the pictures on their way. A picture answers in the browser's time:
 * the clock stands until it has, so a retry a second after a failure falls due
 * at the same moment however slow the answer was.
 */
async function arrivals(limit) {
  while (waiting() && real.Date.now() < limit) {
    await realFrame();
    await turn();
  }
}

async function finish(end, limit, prepare) {
  const before = changes;
  if (now < end) await tick(end - now);
  await turn();
  prepare();
  if (changes === before && !waiting()) return;
  await arrivals(limit);
  await realFrame();
  await turn();
  prepare();
}

/**
 * Real frames until nothing changes in two of them: a size observer or a picture
 * answers in the browser's time, not the clock's. The clock moves the same
 * distance however many frames that took.
 */
export async function quiet(prepare) {
  const end = now + ROUNDS * FRAME;
  const limit = real.Date.now() + PATIENCE;
  let still = 0;
  while (still < 2 && (now < end || waiting()) && real.Date.now() < limit) {
    const before = changes;
    prepare();
    await arrivals(limit);
    await realFrame();
    await turn();
    if (now < end && !waiting()) await tick(FRAME);
    still = changes === before && !waiting() ? still + 1 : 0;
  }
  await finish(end, limit, prepare);
}
