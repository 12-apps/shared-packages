import { createTheme } from "@mui/material/styles/index.js";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR";
import { DescriptionItem } from "../../DescriptionItem";
import { BaseCard, type BaseCardProps } from "../base-card";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { cardGridTracks } from "../data-views-grid-helpers";

/** An unfaded caption: the theme's muted ink itself, not the quieter one a caption fades to, and no opacity over it. */
const MUTED = [createTheme().palette.text.secondary, ""];

/**
 * The rules that keep a tile's content readable (FUT-2436). What a browser
 * makes of them is measured in `base-card-content-fit.test.stories.tsx`.
 */
function renderCard(props: Partial<BaseCardProps>): void {
  render(
    <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
      <BaseCard testId="tile" title="Bruno Lima" subtitle="Garçom, Caixa" {...props} />
    </DataViewsCopyProvider>,
  );
}

/**
 * What keeps a slot from shrinking below its content in every browser. With
 * `hidden`, `auto` is 0; `min-content` is 0 in Firefox. The stories run in
 * Chromium only, so nothing else catches that one.
 */
function expectNeverSqueezed(slot: HTMLElement): void {
  const { minHeight, overflow } = getComputedStyle(slot);
  expect({ minHeight, overflow }).toEqual({ minHeight: "auto", overflow: "clip" });
}

describe("BaseCard content", () => {
  it("clips without becoming a scroll container, so its content sets a minimum height", () => {
    renderCard({});
    expect(getComputedStyle(screen.getByTestId("tile")).overflow).toBe("clip");
  });

  it("is as narrow as its parent, however long its title", () => {
    renderCard({});
    expect(getComputedStyle(screen.getByTestId("tile")).minWidth).toBe("0");
  });

  it("never squeezes the body below its content", () => {
    renderCard({ children: <span data-testid="body" /> });
    expectNeverSqueezed(screen.getByTestId("body").parentElement as HTMLElement);
  });

  it("never squeezes a fallback below its own size", () => {
    renderCard({ imageFallback: <span data-testid="fallback" /> });
    expectNeverSqueezed(screen.getByTestId("fallback").parentElement as HTMLElement);
  });

  it("gives a picture the room there is, and never its natural height", () => {
    renderCard({ image: <img data-testid="picture" alt="" /> });
    const slot = getComputedStyle(screen.getByTestId("picture").parentElement as HTMLElement);
    expect(slot.minHeight).toBe("0");
    expect(slot.contain).toBe("size");
  });

  it("breaks a long word of the subtitle, and draws it unfaded", () => {
    renderCard({});
    const subtitle = getComputedStyle(screen.getByText("Garçom, Caixa"));
    expect(subtitle.overflowWrap).toBe("anywhere");
    expect([subtitle.color, subtitle.opacity]).toEqual(MUTED);
  });
});

describe("cardGridTracks", () => {
  it("lets the one column be narrower than its longest title", () => {
    expect(cardGridTracks(200).gridTemplateColumns(createTheme()).xs).toBe("minmax(0, 1fr)");
  });
});

describe("DescriptionItem label", () => {
  it("is drawn unfaded", () => {
    render(<DescriptionItem label="Papéis" value="Garçom" />);
    const label = getComputedStyle(screen.getByText("Papéis"));
    expect([label.color, label.opacity]).toEqual(MUTED);
  });
});
