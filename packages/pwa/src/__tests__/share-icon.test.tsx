/** The share glyph's size, in every form a host may pass it. */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ShareIcon, type ShareIconProps } from "../react/share-icon";

const styleOf = (size: ShareIconProps["size"]): CSSStyleDeclaration => {
  const { container } = render(<ShareIcon size={size} />);
  const svg = container.querySelector("svg");
  if (!svg) throw new Error("no glyph");
  return getComputedStyle(svg);
};
const fontSizeOf = (size: ShareIconProps["size"]): string => styleOf(size).fontSize;

describe("ShareIcon", () => {
  it("follows the text it is written in when no size is given", () => {
    expect(fontSizeOf(undefined)).toBe("1.1em");
    expect(fontSizeOf(undefined)).not.toBe(fontSizeOf(24));
  });

  it.each([
    [24, "24px"],
    ["24", "24px"],
    ["24px", "24px"],
    ["18.5px", "18.5px"],
  ] as const)("draws %o at %s", (size, drawn) => {
    const { width, height } = styleOf(size);
    expect([width, height]).toEqual([drawn, drawn]);
  });

  it.each([undefined, 24, "20", "32px", "1.5rem"] as const)("sits 0.15 of the TEXT under the line at size %o", (size) => {
    const { fontSize, verticalAlign } = styleOf(size);
    expect(verticalAlign).toBe("-0.15em");
    // Its own size is not its font size, or the em would be the glyph's.
    expect(fontSize).toBe(size === undefined ? "1.1em" : "inherit");
  });

  it("keeps a rem growing with the reader's text", () => {
    expect(styleOf("1.5rem").width).toBe("1.5rem");
  });

  it("has a type that refuses a size it cannot draw", () => {
    // @ts-expect-error an em has no neutral size: it would follow the text instead
    expect(fontSizeOf("2em")).toBe(fontSizeOf(undefined));
    // @ts-expect-error not a number
    expect(fontSizeOf("1.2.3px")).toBe(fontSizeOf(undefined));
    // @ts-expect-error a string nobody checked may hold any unit
    expect(fontSizeOf(String("wide"))).toBe(fontSizeOf(undefined));
  });

  it("takes the colour of the text around it", () => {
    const { container } = render(
      <p style={{ color: "rgb(1, 2, 3)" }}>
        <ShareIcon />
      </p>,
    );
    const svg = container.querySelector("svg");
    expect(svg && getComputedStyle(svg).color).toBe("rgb(1, 2, 3)");
  });

  it("is one line, so a translucent colour is painted once where two strokes cross", () => {
    const { container } = render(<ShareIcon />);
    const lines = [...container.querySelectorAll("path")];
    expect(lines.map((line) => [line.getAttribute("fill"), line.getAttribute("stroke-width")])).toEqual([["none", "1.8"]]);
  });

  it("is decorative: the sentence names the action", () => {
    const { container } = render(<ShareIcon />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.textContent).toBe("");
  });
});
