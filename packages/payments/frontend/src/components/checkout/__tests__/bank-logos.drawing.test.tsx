// @vitest-environment jsdom
/**
 * Every bank mark is a whole drawing and nothing else (FUT-9423): the other half
 * of `bank-logos.test.tsx`, for a mark stripped too hard. It holds no copy of
 * the marks, so a new bank needs no edit here, and it cannot tell that one of
 * several paths is lost or that two marks are swapped.
 */
import { afterEach, describe, expect, it } from "vitest";

import { cleanup, render } from "@testing-library/react";

import { PIX_BANKS } from "../list/bank-apps";
import { BankLogo } from "../list/bank-logos";
import type { PixBankId } from "../list/types";

const DATA_URI = "data:image/svg+xml;base64,";

const SHAPES = ["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "use"];
const ELEMENTS = new Set([...SHAPES, "svg", "g", "defs", "clipPath", "mask", "linearGradient", "radialGradient", "stop"]);
const ATTRIBUTES = new Set([
  "xmlns", "xmlns:xlink", "id", "href", "xlink:href", "viewBox", "preserveAspectRatio", "width", "height",
  "d", "points", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "transform", "style",
  "fill", "fill-rule", "fill-opacity", "clip-path", "clip-rule", "mask", "opacity", "offset", "stop-color", "stop-opacity",
  "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-opacity",
  "gradientUnits", "gradientTransform", "spreadMethod", "clipPathUnits", "maskUnits", "maskContentUnits",
]);

/** The drawing `BankLogo` shows for `bank`, as text. */
function markOf(bank: PixBankId): string {
  const { container } = render(<BankLogo bank={bank} />);
  const src = container.querySelector("img")?.getAttribute("src") ?? "";
  if (!src.startsWith(DATA_URI)) throw new Error(`${bank}: not an inline SVG`);
  return atob(src.slice(DATA_URI.length));
}

/** The ids an attribute refers to, as `url(#x)` or as `href="#x"`. */
function refersTo({ name, value }: Attr): string[] {
  if (name === "href" || name === "xlink:href") return [value.replace(/^#/, "")];
  return Array.from(value.matchAll(/url\(\s*["']?#([^"')\s]+)/g), ([, id]) => id ?? "");
}

function hasViewBox(root: Element): boolean {
  const box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const [, , width = 0, height = 0] = box;
  return box.length === 4 && box.every(Number.isFinite) && width > 0 && height > 0;
}

function faultsOf(element: Element, ids: ReadonlySet<string>): string[] {
  const { tagName } = element;
  const attributes = Array.from(element.attributes);
  const found = attributes.filter(({ name }) => !ATTRIBUTES.has(name)).map(({ name }) => `attribute ${name}`);
  if (!ELEMENTS.has(tagName)) found.push(`element ${tagName}`);
  if (tagName === "path" && !/^\s*m\s*[-+.\d]/i.test(element.getAttribute("d") ?? "")) found.push("path with no d");
  const lost = attributes.flatMap(refersTo).filter((id) => !ids.has(id));
  return [...found, ...lost.map((id) => `nothing has the id ${id}`)];
}

/** What a mark holds beside its drawing, and what its drawing lacks. */
function faults(svg: string): string[] {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (parsed.querySelector("parsererror")) return ["not well-formed"];
  const elements = Array.from(parsed.querySelectorAll("*"));
  const ids = new Set(elements.map(({ id }) => id).filter(Boolean));
  const found = elements.flatMap((element) => faultsOf(element, ids));
  // The parser gives no element for a prolog or a doctype: the mark is its root, from the first character.
  if (!svg.startsWith("<svg")) found.push("something before the root");
  if (!hasViewBox(parsed.documentElement)) found.push("no viewBox");
  if (!elements.some(({ tagName }) => SHAPES.includes(tagName))) found.push("no shape");
  return found;
}

afterEach(cleanup);

describe("the drawing of a bank mark", () => {
  const PATH = '<path d="M0 0h8v8z"/>';
  const mark = (inside: string, root = 'viewBox="0 0 8 8"'): string => `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${inside}</svg>`;

  it.each(PIX_BANKS.map((bank) => [bank]))("%s is whole, and holds nothing else", (bank) => {
    expect(faults(markOf(bank))).toEqual([]);
  });

  it.each([
    ["a path with no d", mark("<path/>"), "path with no d"],
    ["a path whose d is empty", mark('<path d=" "/>'), "path with no d"],
    ["a fill that is not there", mark('<path d="M0 0h8" fill="url(#gone)"/>'), "nothing has the id gone"],
    ["a style that refers to nothing", mark(`<path d="M0 0h8" style="fill:url('#gone')"/>`), "nothing has the id gone"],
    ["a shape used from nowhere", mark('<use href="#gone"/>'), "nothing has the id gone"],
    ["no viewBox", mark(PATH, 'width="8" height="8"'), "no viewBox"],
    ["a viewBox with no size", mark(PATH, 'viewBox="0 0 0 8"'), "no viewBox"],
    ["no shape", mark("<g/>"), "no shape"],
    ["a title", mark(`<title>Bank</title>${PATH}`), "element title"],
    ["a description", mark(`<desc>Bank</desc>${PATH}`), "element desc"],
    ["a style sheet", mark(`<style>.a{}</style>${PATH}`), "element style"],
    ["an editor's data", mark('<path d="M0 0h8" data-name="a"/>'), "attribute data-name"],
    ["a prolog", `<?xml version="1.0"?>${mark(PATH)}`, "something before the root"],
    ["a doctype", `<!DOCTYPE svg>${mark(PATH)}`, "something before the root"],
  ])("refuses %s", (_name, svg, expected) => {
    expect(faults(svg)).toEqual([expected]);
  });

  it("takes a gradient and a shape used twice", () => {
    const defs = '<defs><linearGradient id="a"><stop offset="0" stop-color="red"/></linearGradient><path id="b" d="M0 0h8v8z"/></defs>';
    expect(faults(mark(`${defs}<use href="#b" fill="url(#a)"/>`))).toEqual([]);
  });
});
