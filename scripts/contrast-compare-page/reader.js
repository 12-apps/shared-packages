// What a mounted story paints: `digest` for every element, `items` for the
// words, icons, edges and marks whose contrast the pictures are read for.
import { rgba, seen } from "./colour.js";
import { formOf, KEPT_ASIDE, ringOf, twoPaints, wordsRect } from "./form.js";
import { hash } from "./hash.js";

const SKIP = "script,style,noscript,template,.MuiTouchRipple-root";
const SHAPE = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan"]);
const SIDES = ["Top", "Right", "Bottom", "Left"];
const FIELD = /^(INPUT|TEXTAREA)$/;
/** What the browser draws by itself, in the accent colour. */
const ACCENTED = "input[type=checkbox],input[type=radio],input[type=range],progress";
const NO_WORDS = /^(checkbox|radio|range|hidden|color|file)$/;
/** An svg up to this size is one icon; a larger one is a drawing, read shape by shape. */
const ICON = 64;

const HIDE = `
*,*::before,*::after,::placeholder{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;caret-color:transparent!important;scroll-behavior:auto!important}
.MuiTouchRipple-root{visibility:hidden!important}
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

/** A select shut to one line: the browser draws the chosen option's words, and its list only on the screen's top. */
const shutSelect = (el) => el.localName === "select" && !el.multiple && el.size <= 1;

const fieldText = (el) => {
  if (shutSelect(el)) return el.selectedOptions[0]?.text ?? "";
  return FIELD.test(el.tagName) && !NO_WORDS.test(el.type) ? el.value || el.placeholder : "";
};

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
  if ((out.background || out.gradient) && cs.backgroundClip !== "border-box") out.clip = cs.backgroundClip;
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
  if (cs.maskImage && cs.maskImage !== "none") out.mask = [cs.maskImage, cs.maskSize, cs.maskPosition, cs.maskRepeat, cs.maskMode, cs.maskComposite].join(" ");
}

function wordPaint(cs, out) {
  out.ink = cs.webkitTextFillColor || cs.color;
  if (cs.textDecorationLine !== "none") out.decoration = `${cs.textDecorationLine} ${cs.textDecorationColor}`;
  if (cs.textShadow !== "none") out.textShadow = cs.textShadow;
  if (parseFloat(cs.webkitTextStrokeWidth) > 0) out.textStroke = `${cs.webkitTextStrokeWidth} ${cs.webkitTextStrokeColor}`;
}

function shapePaint(cs, out) {
  if (seen(cs.fill)) out.fill = cs.fill;
  else if (cs.fill.startsWith("url(")) out.fillServer = "url";
  if (seen(cs.stroke) && parseFloat(cs.strokeWidth) > 0) {
    out.stroke = cs.stroke;
    out.strokeLine = `${cs.strokeWidth} ${cs.strokeDasharray}`;
  }
  if (cs.fillOpacity !== "1") out.fillOpacity = cs.fillOpacity;
  if (cs.strokeOpacity !== "1") out.strokeOpacity = cs.strokeOpacity;
}

function paintOf(el, cs) {
  const out = {};
  const tag = el.localName;
  groupPaint(cs, out);
  if (el.namespaceURI.endsWith("svg")) {
    if (SHAPE.has(tag)) shapePaint(cs, out);
    if (tag === "svg") boxPaint(cs, out);
    if (tag === "stop") out.stop = `${cs.stopColor} ${cs.stopOpacity}`;
    return out;
  }
  boxPaint(cs, out);
  if (ownText(el) || fieldText(el)) wordPaint(cs, out);
  if (el.matches(ACCENTED) && cs.accentColor !== "auto") out.accent = cs.accentColor;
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

/** Every element that is drawn, with the styles that draw it and how deep it is. */
function* drawn(root = document.body, depth = 0) {
  for (const el of root.children) {
    if (el.matches(SKIP)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === "none") continue;
    yield { el, cs, depth, visible: cs.visibility === "visible" };
    if (cs.opacity !== "0" && !shutSelect(el)) yield* drawn(el, depth + 1);
  }
}

/** What the page itself is filled with, under every story. */
function pagePaint() {
  const out = {};
  for (const el of [document.documentElement, document.body]) boxPaint(getComputedStyle(el), out);
  return out;
}

export function rows() {
  const out = [{ at: "page", tag: "page", name: "", paint: pagePaint() }];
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

const tenth = (rect) => [rect.left + window.scrollX, rect.top + window.scrollY, rect.width, rect.height].map((part) => Math.round(part * 10)).join();

/** Where a thing is drawn, how large its words are, and what decides whether it is over or under another. */
function placeOf(el, cs, box) {
  const words = ownText(el) && el.namespaceURI.endsWith("xhtml") ? tenth(wordsRect(el)) : "";
  return [tenth(box), words, cs.fontSize, cs.fontWeight, formOf(cs)].join(";");
}

const pseudoPlace = (cs) => [cs.inset, cs.width, cs.height, cs.fontSize, cs.fontWeight, formOf(cs)].join(";");

const SHOWS = ["ink", "background", "gradient", "fill", "fillServer", "stroke", "shadow", "outline", ...SIDES.map((side) => `border${side}`)];
const PICTURE = "img,canvas,video,iframe";

/** Whether an element puts a word, an icon, a fill, an edge or a picture on the page; the frame round a story is not the story. */
const shows = (el, cs, box, paints) =>
  box.width * box.height > 1 && cs.opacity !== "0" && !el.hasAttribute("data-cc-frame") && (el.matches(PICTURE) || paints.some((paint) => paint && SHOWS.some((name) => name in paint)));

/** What an element and its pseudo-elements paint, and where, as one text; and whether any of it shows. */
function printOf({ el, cs, depth }) {
  const box = el.getBoundingClientRect();
  const pseudos = pseudosOf(el).map((which) => [pseudoPaint(el, which), which]);
  const paints = [paintOf(el, cs), ...pseudos.map(([paint]) => paint)];
  const places = pseudos.filter(([paint]) => paint).map(([, which]) => pseudoPlace(getComputedStyle(el, which)));
  return { text: [depth, el.localName, placeOf(el, cs, box), ...places, JSON.stringify(paints)].join("|"), shows: shows(el, cs, box, paints) };
}

/** A scene in one word, equal on both sides only when the same things are painted the same way in the same places. `painted` counts what shows. */
export function digest() {
  const prints = [...drawn()].filter(({ visible }) => visible).map(printOf);
  return { hash: hash([JSON.stringify(pagePaint()), ...prints.map(({ text }) => text)].join("|")), painted: prints.filter((one) => one.shows).length };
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
  return { kind: "text", large, rect: rectOf(rect), ink: rgba(cs.webkitTextFillColor || cs.color), ...group, measured: odd || covered(el, rect), reckoned: reckonedGround(el), ...extra };
}

/** What a word's reading speaks for: its ink, and a line through or under it of that same ink. */
function wordCovers(el, part = "") {
  const at = `${pathOf(el)}${part}`;
  const cs = getComputedStyle(el, part || undefined);
  return cs.textDecorationColor === (cs.webkitTextFillColor || cs.color) ? [`${at}|ink`, `${at}|decoration`] : [`${at}|ink`];
}

const textItem = (el, cs) => wordItem(el, wordsRect(el), cs, { covers: wordCovers(el) });

function fieldItem(el) {
  const empty = !shutSelect(el) && !el.value;
  const cs = getComputedStyle(el, empty ? "::placeholder" : undefined);
  const box = el.getBoundingClientRect();
  const own = getComputedStyle(el);
  const left = box.left + parseFloat(own.paddingLeft);
  const width = box.right - parseFloat(own.paddingRight) - left;
  const item = wordItem(el, new DOMRect(left, box.top, Math.max(0, width), box.height), cs, { covers: wordCovers(el, empty ? "::placeholder" : "") });
  if (!empty) return item;
  const [r, g, b, a] = item.ink;
  return { ...item, ink: [r, g, b, a * Number(cs.opacity)] };
}

function shapeItem(shape) {
  const cs = getComputedStyle(shape);
  const rect = shape.getBoundingClientRect();
  // What a clip, a mask or a pattern is made of is not drawn where it stands.
  if (cs.visibility !== "visible" || cs.display === "none" || shape.closest(KEPT_ASIDE)) return [];
  if (shape.localName === "text" || shape.localName === "tspan") {
    return ownText(shape) ? [{ el: shape, ...wordItem(shape, rect, cs, { ink: rgba(cs.fill), reckoned: null, covers: [`${pathOf(shape)}|fill`] }) }] : [];
  }
  const [name, ...paint] = seen(cs.fill) ? ["fill", cs.fill, cs.fillOpacity] : ["stroke", cs.stroke, cs.strokeOpacity];
  if (!seen(paint[0])) return [];
  const [r, g, b, a] = rgba(paint[0]);
  return [{ el: shape, kind: "shape", rect: rectOf(rect), ink: [r, g, b, a * Number(paint[1])], opacity: groupOf(shape).opacity, twoPaints: twoPaints(paintOf(shape, cs)), covers: [`${pathOf(shape)}|${name}`] }];
}

/**
 * What one reading of a whole drawing speaks for: every paint of it when they
 * are all one, and none when they are not, since the strongest hides the others:
 * `tones` then has the reading say when their ground moved.
 */
function ofOnePaint(parts) {
  const paints = parts.flatMap(([at, paint]) => Object.entries(paint).filter(([name]) => !name.endsWith("Line")).map(([name, value]) => [`${at}|${name}`, value]));
  const values = new Set(paints.map(([, value]) => value));
  const one = values.size === 1 && !/gradient|url/.test([...values][0]);
  return one ? { covers: paints.map(([token]) => token) } : { covers: [], tones: true };
}

const iconPaint = (svg) => ofOnePaint([...svg.querySelectorAll("*")].map((el) => [pathOf(el), paintOf(el, getComputedStyle(el))]));

function svgItems(svg) {
  const box = svg.getBoundingClientRect();
  if (box.width <= ICON && box.height <= ICON) return [{ el: svg, kind: "icon", rect: rectOf(box), ...iconPaint(svg) }];
  return [...svg.querySelectorAll([...SHAPE].join(","))].flatMap(shapeItem);
}

const wholePage = (box) => box.width >= window.innerWidth - 2 && box.height >= window.innerHeight - 2;

/** The colour its pixels have, where nothing fades or filters it on the way. */
function ownPaint(el) {
  const { opacity, odd } = groupOf(el);
  return (colour) => (opacity === 1 && !odd && rgba(colour)[3] === 1 ? { paint: rgba(colour).slice(0, 3) } : {});
}

const widthOf = (cs, side) => parseFloat(cs[`border${side}Width`]);

/** Each side by itself: three sides that stay would hide the one that fades. */
const edgeItems = (cs, at, paintOn) =>
  SIDES.filter((side) => hasBorder(cs, side)).map((side) => ({ kind: "edge", part: side, sides: [side], width: widthOf(cs, side), ...paintOn(cs[`border${side}Color`]), covers: [`${at}|border${side}`] }));

/** What stands round a box: an outline, a ring drawn with a shadow. */
function roundItems(cs, at, paintOn) {
  const out = [];
  if (hasOutline(cs)) {
    const line = parseFloat(cs.outlineWidth);
    out.push({ kind: "outline", width: line, offset: parseFloat(cs.outlineOffset) + line, ...paintOn(cs.outlineColor), covers: [`${at}|outline`] });
  }
  const ring = cs.boxShadow === "none" ? null : ringOf(cs.boxShadow);
  if (ring) out.push({ kind: "ring", width: ring.spread, offset: ring.spread, covers: ring.alone ? [`${at}|shadow`] : [] });
  return out;
}

/** What fills a box: one colour, or a photo or a gradient, of which only the ground is followed. */
function fillItems(el, cs, at, paintOn) {
  const flat = cs.backgroundImage === "none";
  const picture = el.matches(PICTURE) || (!flat && cs.backgroundClip !== "text") ? [{ kind: "picture", covers: [] }] : [];
  if (!flat || rgba(cs.backgroundColor)[3] !== 1) return picture;
  const borders = Object.fromEntries(SIDES.map((side) => [side, widthOf(cs, side)]));
  return [...picture, { kind: "mark", borders, ...paintOn(cs.backgroundColor), covers: [`${at}|background`] }];
}

function boxItems(el, cs, box) {
  if (box.width < 1 || box.height < 1 || wholePage(box)) return [];
  const [at, rect, paintOn] = [pathOf(el), rectOf(box), ownPaint(el)];
  return [...edgeItems(cs, at, paintOn), ...roundItems(cs, at, paintOn), ...fillItems(el, cs, at, paintOn)].map((item) => ({ rect, sides: SIDES, ...item }));
}

function itemsOf(el, cs) {
  if (el.localName === "svg") return svgItems(el);
  if (el.namespaceURI.endsWith("svg")) return [];
  const box = el.getBoundingClientRect();
  const out = boxItems(el, cs, box).map((item) => ({ el, ...item }));
  if (ownText(el)) out.push({ el, ...textItem(el, cs) });
  else if (fieldText(el)) out.push({ el, ...fieldItem(el) });
  const pseudo = pseudosOf(el)
    .map((which) => [`${pathOf(el)}${which}`, pseudoPaint(el, which) ?? {}])
    .filter(([at, paint]) => !at.endsWith("::placeholder") && Object.keys(paint).length > 0);
  if (pseudo.length > 0) out.push({ el, kind: "pseudo", word: pseudo.some(([, paint]) => "ink" in paint), rect: rectOf(box), ...ofOnePaint(pseudo) });
  return out;
}

export function items() {
  const out = [];
  for (const { el, cs, visible } of drawn()) {
    if (!visible || cs.opacity === "0") continue;
    const seenItems = itemsOf(el, cs).filter(({ rect }) => rect[2] >= 1 || rect[3] >= 1);
    out.push(...seenItems.map(({ el: owner, ...item }) => ({ at: pathOf(owner), tag: owner.localName, name: nameOf(owner), off: off(owner), ...item })));
  }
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
