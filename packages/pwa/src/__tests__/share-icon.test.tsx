/** The share glyph's size, in every form a host may pass it. */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ShareIcon, type ShareIconProps } from "../react/share-icon";

const fontSizeOf = (size: ShareIconProps["size"]): string => {
  const { container } = render(<ShareIcon size={size} />);
  const svg = container.querySelector("svg");
  return svg ? getComputedStyle(svg).fontSize : "no glyph";
};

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
    expect(fontSizeOf(size)).toBe(drawn);
  });

  it("keeps a rem growing with the reader's text", () => {
    expect(fontSizeOf("1.5rem")).toBe("1.5rem");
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

  it("is decorative: the sentence names the action", () => {
    const { container } = render(<ShareIcon />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.textContent).toBe("");
  });
});
