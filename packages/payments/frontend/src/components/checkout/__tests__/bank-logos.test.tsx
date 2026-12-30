// @vitest-environment jsdom
/**
 * The six bank marks travel inside a chunk the checkout preloads, so they carry
 * only what draws (FUT-9423). A mark saved again from a drawing editor brings
 * back its metadata, comments, window settings and ids: this refuses them.
 */
import { afterEach, describe, expect, it } from "vitest";

import { cleanup, render } from "@testing-library/react";

import { PIX_BANKS } from "../list/bank-apps";
import { BankLogo } from "../list/bank-logos";
import type { PixBankId } from "../list/types";

const SVG_NS = "http://www.w3.org/2000/svg";
const DATA_URI = "data:image/svg+xml;base64,";

/** Attributes that draw nothing in a mark with no stylesheet and no script. */
const IDLE = new Set(["class", "version"]);

/** The drawing `BankLogo` shows for `bank`, as text. */
function markOf(bank: PixBankId): string {
  const { container } = render(<BankLogo bank={bank} />);
  const src = container.querySelector("img")?.getAttribute("src") ?? "";
  if (!src.startsWith(DATA_URI)) throw new Error(`${bank}: not an inline SVG`);
  return atob(src.slice(DATA_URI.length));
}

function describeAttribute(attribute: Attr, svg: string): string | null {
  const { name, value } = attribute;
  if (name === "id") {
    const used = svg.includes(`url(#${value})`) || svg.includes(`href="#${value}"`);
    return used ? null : `unused id ${value}`;
  }
  if (name === "xmlns") return value === SVG_NS ? null : `namespace ${value}`;
  if (name.includes(":") && name !== "xlink:href" && name !== "xmlns:xlink") return `attribute ${name}`;
  return IDLE.has(name) ? `attribute ${name}` : null;
}

/** Everything in a mark that draws nothing, by name. */
function leftovers(svg: string): string[] {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  if (parsed.querySelector("parsererror")) return ["not well-formed"];
  const found: string[] = [];
  if (svg.includes("<!--")) found.push("comment");
  for (const element of Array.from(parsed.querySelectorAll("*"))) {
    const { localName, namespaceURI } = element;
    if (namespaceURI !== SVG_NS || localName === "metadata") found.push(`element ${element.tagName}`);
    if (localName === "defs" && element.childElementCount === 0) found.push("empty defs");
    if (localName === "g" && element.attributes.length === 0) found.push("idle group");
    for (const attribute of Array.from(element.attributes)) {
      const line = describeAttribute(attribute, svg);
      if (line) found.push(line);
    }
  }
  return found;
}

afterEach(cleanup);

describe("the bank marks", () => {
  it.each(PIX_BANKS.map((bank) => [bank]))("%s carries only what draws", (bank) => {
    const svg = markOf(bank);
    expect(svg).toContain("<path");
    expect(leftovers(svg)).toEqual([]);
  });

  it.each([
    ["a comment", "<!-- saved -->", "comment"],
    ["metadata", "<metadata/>", "element metadata"],
    ["an editor's element", '<e:view xmlns:e="urn:editor"/>', "element e:view"],
    ["an editor's attribute", '<path xmlns:e="urn:editor" e:zoom="1"/>', "attribute e:zoom"],
    ["an id nothing refers to", '<path id="path2"/>', "unused id path2"],
    ["a class", '<path class="a"/>', "attribute class"],
    ["an empty defs", "<defs/>", "empty defs"],
    ["a group that does nothing", "<g><path/></g>", "idle group"],
  ])("refuses %s", (_name, part, expected) => {
    expect(leftovers(`<svg xmlns="${SVG_NS}">${part}</svg>`)).toContain(expected);
  });

  it("keeps an id the drawing refers to", () => {
    const svg = `<svg xmlns="${SVG_NS}"><defs><path id="a"/></defs><use href="#a"/><path fill="url(#a)"/></svg>`;
    expect(leftovers(svg)).toEqual([]);
  });
});
