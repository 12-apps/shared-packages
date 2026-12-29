// What an element of the page stands on and what lies over it, by the styles of its neighbours.
import { rgba, seen } from "./colour.js";
import { groundOf, lit, mostOf, plainOf } from "./layers.mjs";

export const SHAPE = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan"]);

/** The opacity and the ground a word shares with the group it fades in. */
export function groupOf(el) {
  const chain = [];
  let opacity = 1;
  let last = -1;
  let odd = false;
  for (let at = el; at; at = at.parentElement) {
    const cs = getComputedStyle(at);
    if (Number(cs.opacity) < 1) {
      opacity *= Number(cs.opacity);
      last = chain.length;
    }
    odd ||= cs.filter !== "none" || cs.mixBlendMode !== "normal";
    chain.push(cs);
  }
  const ground = chain.slice(0, last + 1).find((cs) => seen(cs.backgroundColor));
  return { opacity, under: ground ? rgba(ground.backgroundColor) : [0, 0, 0, 0], odd };
}

/** Whether a scroller or a clip above an element leaves this point of the page out. */
function clipped(el, x, y) {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
    const cs = getComputedStyle(at);
    if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
    const box = at.getBoundingClientRect();
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) return true;
  }
  return false;
}

/** Where along its first line an element is asked what lies on it. */
const ACROSS = [0.5, 0.02, 0.25, 0.75, 0.98];

/** What is painted over an element at a point of the screen; null when the element is not there at all. */
function above(el, x, y) {
  const stack = document.elementsFromPoint(x, y);
  const mine = stack.findIndex((one) => el.contains(one));
  if (mine < 0) return null;
  return stack.slice(0, mine).filter((one) => !one.contains(el)).map((one) => {
    const cs = getComputedStyle(one);
    const [r, g, b, a] = rgba(cs.backgroundColor);
    return { fill: [r, g, b, a * groupOf(one).opacity], drawn: cs.backgroundImage !== "none" };
  });
}

/**
 * What stands between an element and a reader. `hidden`: its middle is clipped
 * away, or a fill that hides more than it shows lies on a part of its first
 * line, as a backdrop or a tip does. `veil`: a thinner fill on its middle.
 * `drawn`: a gradient or a picture lies there. Off the screen only the clip can be asked.
 */
function coverOf(el, { left, top, width, height }) {
  const [middle, y] = [left + width / 2, top + height / 2];
  if (clipped(el, middle, y)) return { hidden: true };
  const points = ACROSS.map((share) => left + width * share).filter((x) => x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight);
  const layers = points.map((x) => above(el, x, y));
  // Its ends may stand past a clip; its middle is its own.
  if (points[0] === middle && layers[0] === null) return { hidden: true };
  const all = layers.flatMap((one) => one ?? []);
  if (all.some(({ fill }) => fill[3] >= 0.5)) return { hidden: true };
  const veil = points[0] === middle ? layers[0].map(({ fill }) => fill).find((fill) => fill[3] > 0) : undefined;
  return { hidden: false, veil, drawn: all.some((one) => one.drawn) };
}

const PHOTO = /^(img|video|canvas|image)$/;
const PICTURED = /url\("?(?!"?data:image\/svg)/;

/** What an element lays at a point: `photo`, or its fill and whether anything else than that fill colours it. */
function layerOf(el) {
  const cs = getComputedStyle(el);
  if (PHOTO.test(el.localName) || PICTURED.test(cs.backgroundImage)) return { photo: true };
  const fill = rgba(SHAPE.has(el.localName) ? cs.fill : cs.backgroundColor);
  const plain = plainOf(cs.backgroundImage);
  const more = [plain ? "none" : cs.backgroundImage, cs.backdropFilter].filter((one) => one && one !== "none");
  const [r, g, b, a] = plain ? lit(fill, rgba(plain)) : fill;
  return { fill: [r, g, b, a * groupOf(el).opacity], more };
}

/** What lies under an element at a point, by the styles of it. */
function standAt(el, x, y) {
  const stack = document.elementsFromPoint(x, y);
  const mine = stack.findIndex((one) => el.contains(one));
  // What an icon or a word of a drawing paints is its ink, not its ground.
  const under = (mine < 0 ? chainOf(el) : stack.slice(mine)).filter((one) => !el.contains(one) || !one.namespaceURI.endsWith("svg"));
  const layers = [];
  for (const one of under) {
    const layer = layerOf(one);
    if (layer.photo) return { photo: true };
    if (layer.fill[3] > 0 || layer.more.length > 0) layers.push(layer);
    if (layer.fill[3] === 1) break;
  }
  return groundOf(layers);
}

const WITHIN = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75], [0.5, 0.5]];

/** What a word or an icon stands on, by the styles of what lies under it at five points, so no font can move it. */
const standOf = (el, { left, top, width, height }) => mostOf(WITHIN.map(([across, down]) => standAt(el, left + width * across, top + height * down)));

function chainOf(el) {
  const chain = [];
  for (let at = el; at; at = at.parentElement) chain.push(at);
  return chain;
}

/** The ground a word would have by its ancestors' colours alone, when no pixel shows it. */
export function reckonedGround(el) {
  const layers = [];
  for (let at = el; at; at = at.parentElement) {
    const cs = getComputedStyle(at);
    if (cs.backgroundImage !== "none") return null;
    const layer = rgba(cs.backgroundColor);
    if (layer[3] > 0) layers.push(layer);
    if (layer[3] === 1) break;
  }
  return layers.reverse().reduce((g, [r, gg, b, a]) => [r * a + g[0] * (1 - a), gg * a + g[1] * (1 - a), b * a + g[2] * (1 - a)], [255, 255, 255]);
}

export const placeOf = (el, rect) => ({ cover: coverOf(el, rect), stand: standOf(el, rect) });
