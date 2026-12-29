#!/usr/bin/env node
/**
 * Proves what scripts/contrast-compare-page/reader.js says of a page, in jsdom.
 * Each element states its own styles and box, since jsdom lays nothing out:
 * `css` holds computed values by name, `box` the left, top, width and height.
 */
import { JSDOM } from "jsdom";

import { checks } from "./contrast-compare-fixtures.mjs";

const { same, end } = checks("contrast-compare page selftest");

const CLEAR = "rgba(0, 0, 0, 0)";
const INK = "rgb(20, 20, 20)";
const RED = "rgb(170, 20, 40)";
const PLAIN = {
  display: "block", visibility: "visible", opacity: "1", filter: "none", mixBlendMode: "normal", backgroundColor: CLEAR, backgroundImage: "none", boxShadow: "none",
  outlineStyle: "none", outlineWidth: "0px", outlineOffset: "0px", color: INK, textDecorationLine: "none", textDecorationColor: INK, textShadow: "none", fontSize: "14px", fontWeight: "400",
  textAlign: "start", padding: "0px", paddingLeft: "0px", paddingRight: "0px", position: "static", zIndex: "auto", overflow: "visible", clipPath: "none",
  fill: "none", stroke: "none", strokeWidth: "1px", fillOpacity: "1", strokeOpacity: "1", content: "none",
};
for (const side of ["Top", "Right", "Bottom", "Left"]) Object.assign(PLAIN, { [`border${side}Width`]: "0px", [`border${side}Style`]: "none", [`border${side}Color`]: INK });

const { window } = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const { document, Element, HTMLCanvasElement, Range } = window;
HTMLCanvasElement.prototype.getContext = () => null;
const boxOf = (el) => {
  const [left, top, width, height] = (el.closest("[box]")?.getAttribute("box") ?? "0 0 100 20").split(" ").map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height };
};
Element.prototype.getBoundingClientRect = function () {
  return boxOf(this);
};
Range.prototype.getBoundingClientRect = function () {
  return boxOf(this.startContainer);
};
document.elementFromPoint = () => null;
const stated = (el, name) => Object.fromEntries((el.getAttribute(name) ?? "").split(";").filter(Boolean).map((one) => one.split(/:(.*)/s).slice(0, 2).map((part) => part.trim())));
globalThis.window = window;
globalThis.document = document;
globalThis.DOMRect = class {
  constructor(left, top, width, height) {
    Object.assign(this, { left, top, width, height });
  }
};
globalThis.getComputedStyle = (el, pseudo) => ({ ...PLAIN, ...stated(el, pseudo ? pseudo.replace("::", "") : "css") });

const { digest, items, rows } = await import("./contrast-compare-page/reader.js");

const show = (html, body = "") => {
  document.body.setAttribute("css", body);
  document.body.innerHTML = html;
};
const hashOf = (...page) => {
  show(...page);
  return digest().hash;
};
const paintedOf = (html) => {
  show(html);
  return digest().painted;
};
const read = (html) => {
  show(html);
  return items();
};
const coversOf = (html, kind) => read(html).filter((item) => item.kind === kind).map(({ covers }) => covers);

// ── Two scenes are one only when the same is painted in the same place ──────
const BASE = '<p box="0 0 90 20" css="color:rgb(20, 20, 20)">Save</p>';
same("the same page gives the same word", hashOf(BASE) === hashOf(BASE), true);
const others = {
  ink: [BASE.replace("20, 20, 20", "120, 20, 20")],
  fill: [BASE.replace("css=\"", `css="backgroundColor:${RED};`)],
  place: [BASE.replace('"0 0', '"4 0')],
  size: [BASE.replace("90 20", "80 20")],
  "font size": [BASE.replace("css=\"", 'css="fontSize:12px;')],
  "font weight": [BASE.replace("css=\"", 'css="fontWeight:700;')],
  stacking: [BASE.replace("css=\"", 'css="zIndex:3;')],
  "a pseudo-element's fill": [BASE.replace("<p", `<p before='content:"";backgroundColor:${RED}'`)],
  "the page's own fill": [BASE, `backgroundColor:${RED}`],
};
for (const [what, page] of Object.entries(others)) same(`the ${what} changes it`, hashOf(...page) === hashOf(BASE), false);
same("so does a pseudo-element's place", hashOf(BASE.replace("<p", `<p before='content:"";backgroundColor:${RED};width:4px'`)) === hashOf(BASE.replace("<p", `<p before='content:"";backgroundColor:${RED};width:9px'`)), false);
same("so does how deep a thing is", hashOf("<div><b></b></div><i></i>") === hashOf("<div><b></b><i></i></div>"), false);
const fill = (box) => `<div box="${box}" css="backgroundColor:${RED}"></div>`;
same("and where a thing with no words is", hashOf(fill("0 0 90 20")) === hashOf(fill("4 0 90 20")), false);
const before = (colour) => `<div before='content:"";backgroundColor:${colour}'></div>`;
same("and the colour alone of a pseudo-element, which shows by itself", [hashOf(before(RED)) === hashOf(before(INK)), paintedOf(before(RED))], [false, 1]);
show(BASE, `backgroundColor:${RED}`);
same("the page's own fill is a row of its own", rows()[0], { at: "page", tag: "page", name: "", paint: { background: RED } });

// ── What shows ──────────────────────────────────────────────────────────────
same("a story that draws nothing shows nothing", paintedOf('<div data-cc-frame="" css="backgroundColor:rgb(1, 2, 3)"><div></div></div>'), 0);
same("nor does what cannot be seen", paintedOf(`<p css="opacity:0">a</p><p css="visibility:hidden">a</p><p css="display:none">a</p><p box="0 0 1 1">a</p>`), 0);
same("a word, a picture and a fill do", paintedOf(`<p>a</p><img><div css="backgroundColor:${RED}"></div>`), 3);

// ── What each reading speaks for ────────────────────────────────────────────
same("a word speaks for its ink, and for a line of the same ink", [coversOf("<p>a</p>", "text"), coversOf(`<p css="textDecorationColor:${RED}">a</p>`, "text")], [[["0|ink", "0|decoration"]], [["0|ink"]]]);
const LINE = (side) => `border${side}Width:1px;border${side}Style:solid`;
const edges = read(`<div css="${LINE("Top")};${LINE("Left")}"></div>`).filter(({ kind }) => kind === "edge");
same("each side of a border is read by itself", edges.map(({ part, sides, covers }) => [part, sides, covers]), [["Top", ["Top"], ["0|borderTop"]], ["Left", ["Left"], ["0|borderLeft"]]]);
const icon = (one, other) => `<svg box="0 0 24 24"><path css="fill:${one}"></path><path css="fill:${other}"></path></svg>`;
same("an icon of one paint speaks for it, one of two for none", [coversOf(icon(RED, RED), "icon"), coversOf(icon(RED, INK), "icon")], [[["0.0|fill", "0.1|fill"]], [[]]]);
const shape = '<svg box="0 0 200 200"><path css="fill:rgb(170, 20, 40);fillOpacity:0.5"></path></svg>';
same("a large drawing is read shape by shape, as faded as it is", read(shape).map(({ kind, ink, covers }) => [kind, ink, covers]), [["shape", [170, 20, 40, 0.5], ["0.0|fill"]]]);
const ring = (shadow) => read(`<div css="boxShadow:${shadow}"></div>`).map(({ kind, width, covers }) => [kind, width, covers]);
same("a hard ring is read, and speaks for a shadow that is nothing else", [ring(`${RED} 0px 0px 0px 2px`), ring(`${RED} 0px 0px 0px 2px, ${INK} 0px 2px 6px 0px`), ring(`${INK} 0px 2px 6px 0px`)], [[["ring", 2, ["0|shadow"]]], [["ring", 2, []]], []]);
same("a soft, a flat or an inner shadow is no ring", [`${RED} 0px 0px 4px 2px`, `${RED} 0px 2px 0px 0px`, `${RED} 0px 0px 0px 2px inset`].map(ring), [[], [], []]);
const pseudo = read(`<div before='content:"";outlineStyle:solid;outlineWidth:2px;outlineColor:${RED}'></div>`);
same("a pseudo-element's own ring is read", pseudo.map(({ kind, word, covers }) => [kind, word, covers]), [["pseudo", false, ["0::before|outline"]]]);
same("and one that writes a word says so", read(`<div after='content:"*"'></div>`).map(({ kind, word }) => [kind, word]), [["pseudo", true]]);
same("a solid fill is read, a see-through one is not", [coversOf(`<div css="backgroundColor:${RED}"></div>`, "mark"), coversOf('<div css="backgroundColor:rgba(1, 2, 3, 0.5)"></div>', "mark")], [[["0|background"]], []]);
same("a select shut to one line is its chosen words", read("<select><option>One</option><option selected>Two</option></select>").map(({ kind, tag, name }) => [kind, tag, name.startsWith("Two")]), [["text", "select", true]]);
same("a word on glass is faded as its group is", read(`<div css="opacity:0.5;backgroundColor:${RED}"><p>a</p></div>`).filter(({ kind }) => kind === "text").map(({ opacity, under }) => [opacity, under]), [[0.5, [170, 20, 40, 1]]]);
same("what is off is marked so", read('<button disabled="">a</button>').map(({ off }) => off), [true]);

end();
