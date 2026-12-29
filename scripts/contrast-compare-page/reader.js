// What a mounted story paints: `digest` for every element, `items` for the
// words, icons, edges and marks whose contrast the pictures are read for.
import { rgba, seen } from "./colour.js";

const SKIP = "script,style,noscript,template,.MuiTouchRipple-root";
const SHAPE = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan"]);
const SIDES = ["Top", "Right", "Bottom", "Left"];
const FIELD = /^(INPUT|TEXTAREA)$/;
const NO_WORDS = /^(checkbox|radio|range|hidden|color|file)$/;
/** An svg up to this size is one icon; a larger one is a drawing, read shape by shape. */
const ICON = 64;

const HIDE = `
*,*::before,*::after,::placeholder{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;caret-color:transparent!important;scroll-behavior:auto!important}
.MuiTouchRipple-root{visibility:hidden!important}
.cc-hit *{pointer-events:auto!important}
.cc-words *,.cc-words *::before,.cc-words *::after,.cc-words ::placeholder{-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;text-shadow:none!important}
.cc-words svg text,.cc-words svg tspan{fill:transparent!important;stroke:transparent!important}
.cc-icons svg,.cc-icons svg *{visibility:hidden!important}
.cc-pseudo *::before,.cc-pseudo *::after{visibility:hidden!important}`;

/** Finish what animates through the browser's own API; the clock moves the rest. */
export function prepare() {
  if (!document.getElementById("cc-still")) {
    const style = document.createElement("style");
    style.id = "cc-still";
    style.textContent = HIDE;
    document.head.append(style);
  }
  for (const animation of document.getAnimations()) {
    try {
      animation.finish();
    } catch {
      animation.cancel();
    }
  }
}

const ownText = (el) => {
  let text = "";
  for (const node of el.childNodes) if (node.nodeType === 3) text += node.nodeValue;
  return text.trim();
};

const fieldText = (el) => (FIELD.test(el.tagName) && !NO_WORDS.test(el.type) ? el.value || el.placeholder : "");

function nameOf(el) {
  const text = ownText(el) || fieldText(el) || el.getAttribute("aria-label") || el.textContent.trim();
  const found = text || el.closest("[aria-label]")?.getAttribute("aria-label") || "";
  return found.replace(/\s+/g, " ").slice(0, 32);
}

export function pathOf(el) {
  const steps = [];
  for (let at = el; at && at !== document.body; at = at.parentElement) {
    steps.push([...at.parentElement.children].indexOf(at));
  }
  return steps.reverse().join(".");
}

const hasBorder = (cs, side) => parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== "none" && seen(cs[`border${side}Color`]);
const hasOutline = (cs) => cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 && seen(cs.outlineColor);

function boxPaint(cs, out) {
  if (seen(cs.backgroundColor)) out.background = cs.backgroundColor;
  if (cs.backgroundImage !== "none") out.gradient = cs.backgroundImage;
  for (const side of SIDES) {
    if (!hasBorder(cs, side)) continue;
    out[`border${side}`] = cs[`border${side}Color`];
    out[`border${side}Line`] = `${parseFloat(cs[`border${side}Width`])}px ${cs[`border${side}Style`]}`;
  }
  if (hasOutline(cs)) {
    out.outline = cs.outlineColor;
    out.outlineLine = `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineOffset}`;
  }
  if (cs.boxShadow !== "none") out.shadow = cs.boxShadow;
}

function groupPaint(cs, out) {
  if (cs.opacity !== "1") out.opacity = cs.opacity;
  if (cs.filter !== "none") out.filter = cs.filter;
  if (cs.backdropFilter && cs.backdropFilter !== "none") out.backdrop = cs.backdropFilter;
  if (cs.mixBlendMode !== "normal") out.blend = cs.mixBlendMode;
}

function wordPaint(cs, out) {
  out.ink = cs.webkitTextFillColor || cs.color;
  if (cs.textDecorationLine !== "none") out.decoration = `${cs.textDecorationLine} ${cs.textDecorationColor}`;
  if (cs.textShadow !== "none") out.textShadow = cs.textShadow;
}

function shapePaint(cs, out) {
  if (seen(cs.fill)) out.fill = cs.fill;
  else if (cs.fill.startsWith("url(")) out.fillServer = "url";
  if (seen(cs.stroke) && parseFloat(cs.strokeWidth) > 0) out.stroke = cs.stroke;
  if (cs.fillOpacity !== "1") out.fillOpacity = cs.fillOpacity;
  if (cs.strokeOpacity !== "1") out.strokeOpacity = cs.strokeOpacity;
}

function paintOf(el, cs) {
  const out = {};
  const tag = el.localName;
  groupPaint(cs, out);
  if (el.namespaceURI.endsWith("svg")) {
    if (SHAPE.has(tag)) shapePaint(cs, out);
    if (tag === "stop") out.stop = `${cs.stopColor} ${cs.stopOpacity}`;
    return out;
  }
  boxPaint(cs, out);
  if (ownText(el) || fieldText(el)) wordPaint(cs, out);
  return out;
}

function pseudoPaint(el, which) {
  const cs = getComputedStyle(el, which);
  if (which === "::placeholder") {
    const out = {};
    groupPaint(cs, out);
    wordPaint(cs, out);
    return out;
  }
  if (cs.content === "none" || cs.content === "normal" || cs.display === "none" || cs.visibility === "hidden") return null;
  const out = {};
  groupPaint(cs, out);
  boxPaint(cs, out);
  if (cs.content !== '""') wordPaint(cs, out);
  return out;
}

const pseudosOf = (el) => {
  if (el.namespaceURI.endsWith("svg")) return [];
  return FIELD.test(el.tagName) && !el.value && el.placeholder ? ["::placeholder"] : ["::before", "::after"];
};

/** Every element that is drawn, with the styles that draw it. */
function* drawn(root = document.body) {
  for (const el of root.children) {
    if (el.matches(SKIP)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none") continue;
    yield { el, cs, visible: cs.visibility === "visible" };
    if (cs.opacity !== "0") yield* drawn(el);
  }
}

export function rows() {
  const out = [];
  for (const { el, cs, visible } of drawn()) {
    if (!visible) continue;
    const add = (part, paint) => {
      if (paint && Object.keys(paint).length > 0) {
        out.push({ at: `${pathOf(el)}${part}`, tag: `${el.localName}${part}`, name: nameOf(el), paint });
      }
    };
    add("", paintOf(el, cs));
    pseudosOf(el).forEach((which) => add(which, pseudoPaint(el, which)));
  }
  return out;
}

/** 53 bits of a string, enough to tell two paintings apart. */
function hash(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

export function digest() {
  const paints = [];
  const boxes = [];
  for (const { el, cs, visible } of drawn()) {
    if (!visible) continue;
    const { x, y, width, height } = el.getBoundingClientRect();
    boxes.push(x, y, width, height);
    paints.push(el.localName, JSON.stringify(paintOf(el, cs)), ...pseudosOf(el).map((which) => JSON.stringify(pseudoPaint(el, which))));
  }
  return { hash: hash(paints.join("|")), boxes: hash(boxes.map(Math.round).join("|")), painted: paints.length };
}

/** How a control and what it holds is painted, words aside. */
export const looks = (el) => hash([el, ...el.querySelectorAll("*")].map((one) => JSON.stringify(paintOf(one, getComputedStyle(one)))).join("|"));

/** The opacity and the ground a word shares with the group it fades in. */
function groupOf(el) {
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

const rectOf = (rect) => [rect.left + window.scrollX, rect.top + window.scrollY, rect.width, rect.height];

function covered(el, rect) {
  const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return Boolean(top) && !el.contains(top) && !top.contains(el);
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

/** The part of an element's box that its own clip and those above it leave: past it, the words are a neighbour's. */
function leftOf(el, rect) {
  let [left, top, right, bottom] = [rect.left, rect.top, rect.right, rect.bottom];
  for (let at = el; at && at !== document.body; at = at.parentElement) {
    const cs = getComputedStyle(at);
    if (cs.display === "inline" || (cs.overflowX === "visible" && cs.overflowY === "visible")) continue;
    const box = at.getBoundingClientRect();
    [left, top, right, bottom] = [Math.max(left, box.left), Math.max(top, box.top), Math.min(right, box.right), Math.min(bottom, box.bottom)];
  }
  return rectOf(right > left && bottom > top ? new DOMRect(left, top, right - left, bottom - top) : rect);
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

const off = (el) => Boolean(el.closest("[disabled],[aria-disabled=true],.Mui-disabled"));

/** The ground a word would have by its ancestors' colours alone, when no pixel shows it. */
function reckonedGround(el) {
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

function wordItem(el, rect, cs, extra) {
  const size = parseFloat(cs.fontSize);
  const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
  const { odd, ...group } = groupOf(el);
  return { kind: "text", large, rect: rectOf(rect), seenRect: leftOf(el, rect), ink: rgba(cs.webkitTextFillColor || cs.color), ...group, odd, measured: odd || covered(el, rect), reckoned: reckonedGround(el), ...extra };
}

function textItem(el, cs) {
  const range = document.createRange();
  const texts = [...el.childNodes].filter((node) => node.nodeType === 3 && node.nodeValue.trim());
  range.setStartBefore(texts[0]);
  range.setEndAfter(texts.at(-1));
  return wordItem(el, range.getBoundingClientRect(), cs, { cover: coverOf(el, range.getClientRects()[0] ?? el.getBoundingClientRect()) });
}

function fieldItem(el) {
  const empty = !el.value;
  const cs = getComputedStyle(el, empty ? "::placeholder" : undefined);
  const box = el.getBoundingClientRect();
  const own = getComputedStyle(el);
  const left = box.left + parseFloat(own.paddingLeft);
  const width = box.right - parseFloat(own.paddingRight) - left;
  const item = wordItem(el, new DOMRect(left, box.top, Math.max(0, width), box.height), cs, { cover: coverOf(el, box) });
  if (!empty) return item;
  const [r, g, b, a] = item.ink;
  return { ...item, ink: [r, g, b, a * Number(cs.opacity)] };
}

function shapeItem(shape) {
  const cs = getComputedStyle(shape);
  const rect = shape.getBoundingClientRect();
  if (cs.visibility !== "visible" || cs.display === "none") return [];
  if (shape.localName === "text" || shape.localName === "tspan") {
    return ownText(shape) ? [{ el: shape, ...wordItem(shape, rect, cs, { ink: rgba(cs.fill), reckoned: null, cover: coverOf(shape, rect) }) }] : [];
  }
  const paint = seen(cs.fill) ? [cs.fill, cs.fillOpacity] : [cs.stroke, cs.strokeOpacity];
  if (!seen(paint[0])) return [];
  const [r, g, b, a] = rgba(paint[0]);
  return [{ el: shape, kind: "shape", rect: rectOf(rect), ink: [r, g, b, a * Number(paint[1])], opacity: groupOf(shape).opacity }];
}

/** The colours an icon is drawn with, whatever its size and place. */
function iconLook(svg) {
  const paints = [...svg.querySelectorAll([...SHAPE].join(","))].map((shape) => JSON.stringify(paintOf(shape, getComputedStyle(shape))));
  return [...new Set(paints)].sort().concat(groupOf(svg).opacity.toFixed(2)).join(" ");
}

function svgItems(svg) {
  const box = svg.getBoundingClientRect();
  if (box.width <= ICON && box.height <= ICON) return [{ el: svg, kind: "icon", rect: rectOf(box), look: iconLook(svg), cover: coverOf(svg, box) }];
  return [...svg.querySelectorAll([...SHAPE].join(","))].flatMap(shapeItem);
}

/** A hard ring drawn with a shadow: no blur, some spread. */
function ringOf(shadow) {
  const plain = shadow.replace(/\([^)]*\)/g, (inside) => inside.replace(/,/g, ";"));
  for (const one of plain.split(",")) {
    const [, , blur, spread] = [...one.matchAll(/(-?[\d.]+)px/g)].map((hit) => Number(hit[1]));
    if (!one.includes("inset") && blur === 0 && spread > 0) return spread;
  }
  return 0;
}

const wholePage = (box) => box.width >= window.innerWidth - 2 && box.height >= window.innerHeight - 2;

function boxItems(cs, box) {
  if (box.width < 3 || box.height < 1 || wholePage(box)) return [];
  const rect = rectOf(box);
  const out = [];
  const sides = SIDES.filter((side) => hasBorder(cs, side));
  if (sides.length > 0) out.push({ kind: "edge", rect, sides, width: parseFloat(cs[`border${sides[0]}Width`]) });
  if (hasOutline(cs)) {
    const line = parseFloat(cs.outlineWidth);
    out.push({ kind: "outline", rect, sides: SIDES, width: line, offset: parseFloat(cs.outlineOffset) + line });
  }
  const ring = cs.boxShadow === "none" ? 0 : ringOf(cs.boxShadow);
  if (ring > 0) out.push({ kind: "ring", rect, sides: SIDES, width: ring, offset: ring });
  const solid = cs.backgroundImage === "none" && rgba(cs.backgroundColor)[3] === 1;
  if (solid) out.push({ kind: "mark", rect, sides: SIDES });
  return out;
}

function itemsOf(el, cs) {
  if (el.localName === "svg") return svgItems(el);
  if (el.namespaceURI.endsWith("svg")) return [];
  const box = el.getBoundingClientRect();
  const out = boxItems(cs, box).map((item) => ({ el, ...item }));
  if (ownText(el)) out.push({ el, ...textItem(el, cs) });
  else if (fieldText(el)) out.push({ el, ...fieldItem(el) });
  const pseudo = pseudosOf(el).filter((which) => which !== "::placeholder" && Object.keys(pseudoPaint(el, which) ?? {}).length > 0);
  if (pseudo.length > 0) out.push({ el, kind: "pseudo", rect: rectOf(box) });
  return out;
}

export function items() {
  const out = [];
  document.documentElement.classList.add("cc-hit");
  for (const { el, cs, visible } of drawn()) {
    if (!visible || cs.opacity === "0") continue;
    const seenItems = itemsOf(el, cs).filter(({ rect }) => rect[2] >= 1 || rect[3] >= 1);
    out.push(...seenItems.map(({ el: owner, ...item }) => ({ at: pathOf(owner), tag: owner.localName, name: nameOf(owner), off: off(owner), ...item })));
  }
  document.documentElement.classList.remove("cc-hit");
  return out;
}

/** The picture's size: all the story takes, within reason. */
export const extent = () => Math.min(8000, Math.max(window.innerHeight, document.documentElement.scrollHeight));

export const hide = (words, icons, pseudo) => {
  const { classList } = document.documentElement;
  classList.toggle("cc-words", words);
  classList.toggle("cc-icons", icons);
  classList.toggle("cc-pseudo", pseudo);
};
