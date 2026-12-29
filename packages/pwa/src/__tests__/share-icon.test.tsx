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

  it("is one filled path, so a translucent colour is painted once where two parts overlap", () => {
    const { container } = render(<ShareIcon />);
    const parts = [...container.querySelectorAll("path")];
    expect(parts.map((part) => part.getAttribute("stroke"))).toEqual([null]);
  });

  it("draws the box, its two lips and the arrow leaving it", () => {
    const { container } = render(<ShareIcon />);
    expect(container.querySelector("path")?.getAttribute("d")).toBe(
      "M8 12.4H5.5a.9.9 0 0 1 0-1.8H8a.9.9 0 0 1 0 1.8ZM6.4 11.5v8a.9.9 0 0 1-1.8 0v-8a.9.9 0 0 1 1.8 0ZM5.5 18.6h13a.9.9 0 0 1 0 1.8h-13a.9.9 0 0 1 0-1.8ZM17.6 19.5v-8a.9.9 0 0 1 1.8 0v8a.9.9 0 0 1-1.8 0ZM18.5 12.4H16a.9.9 0 0 1 0-1.8h2.5a.9.9 0 0 1 0 1.8ZM11.1 14.5v-11a.9.9 0 0 1 1.8 0v11a.9.9 0 0 1-1.8 0ZM7.864 6.364l3.5-3.5a.9.9 0 0 1 1.272 1.272l-3.5 3.5a.9.9 0 0 1-1.272-1.272ZM12.636 2.864l3.5 3.5a.9.9 0 0 1-1.272 1.272l-3.5-3.5a.9.9 0 0 1 1.272-1.272Z",
    );
  });

  it("is decorative: the sentence names the action", () => {
    const { container } = render(<ShareIcon />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.textContent).toBe("");
  });
});
