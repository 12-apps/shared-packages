/**
 * The trigger cuts a long label with an ellipsis; its title keeps the words
 * whole, and a full-width trigger is not held to the compact width (FUT-8311:
 * "Toda a rede › Belo Horizonte › Savassi" was cut in a wide panel and shown
 * nowhere whole). A label that fits carries no title, so no tooltip repeats
 * what is already read (FUT-8315). jsdom does no layout, so a case sets the
 * widths the browser would measure.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PT_BR_CATEGORY_SELECT_COPY } from "../../../../pt-BR";
import { CategorySelect } from "../CategorySelect";
import type { CategorySelectOption } from "../CategorySelect.types";

const OPTIONS: CategorySelectOption[] = [
  { id: "net", name: "Toda a rede" },
  { id: "bh", name: "Belo Horizonte", parentId: "net" },
  { id: "sav", name: "Savassi", parentId: "bh" },
];

/** The label's measured widths: `scroll` over `client` is a cut label. */
function measure(scroll: number, client: number): void {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scroll);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(client);
}

function draw(fullWidth: boolean, value: string | null): HTMLElement {
  render(
    <CategorySelect
      copy={PT_BR_CATEGORY_SELECT_COPY}
      mode="single"
      options={OPTIONS}
      value={value}
      onChange={vi.fn()}
      fullWidth={fullWidth}
      dataTestId="cat"
    />,
  );
  return screen.getByTestId("cat-trigger");
}

function label(fullWidth: boolean, value: string | null): HTMLElement {
  const shown = draw(fullWidth, value).querySelector("[title]");
  if (!(shown instanceof HTMLElement)) throw new Error("the trigger label has no title");
  return shown;
}

describe("CategorySelect trigger: a cut label is still had whole", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("gives a label that fits no title, full width or compact", async () => {
    measure(120, 300);
    const full = draw(true, "sav");
    await waitFor(() => expect(full.querySelector("[title]")).toBeNull());
    cleanup();
    const compact = draw(false, null);
    await waitFor(() => expect(compact.querySelector("[title]")).toBeNull());
  });

  it("titles the chosen path with every level", () => {
    measure(300, 190);
    const shown = label(false, "sav");

    expect(shown).toHaveAttribute("title", "Toda a rede › Belo Horizonte › Savassi");
    expect(shown).toHaveTextContent("Toda a rede › Belo Horizonte › Savassi");
  });

  it("titles the placeholder when nothing is chosen", () => {
    measure(300, 190);
    expect(label(false, null)).toHaveAttribute("title", PT_BR_CATEGORY_SELECT_COPY.placeholderSingle);
  });

  it("lets a full-width trigger's label take the width, and caps a compact one", () => {
    measure(300, 190);
    expect(getComputedStyle(label(true, "sav")).maxWidth).toBe("none");
    cleanup();
    expect(getComputedStyle(label(false, "sav")).maxWidth).not.toBe("none");
  });
});

describe("CategorySelect trigger: clearable", () => {
  afterEach(cleanup);

  function draw(clearable?: boolean): void {
    render(
      <CategorySelect
        copy={PT_BR_CATEGORY_SELECT_COPY}
        mode="single"
        options={OPTIONS}
        value="sav"
        onChange={vi.fn()}
        clearable={clearable}
        dataTestId="cat"
      />,
    );
  }

  it("offers the clear by default when something is chosen", () => {
    draw();
    expect(screen.getByLabelText(PT_BR_CATEGORY_SELECT_COPY.clearSelection)).toBeInTheDocument();
  });

  it("draws no clear for a field that must hold a value", async () => {
    draw(false);
    expect(screen.getByTestId("cat-trigger")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByLabelText(PT_BR_CATEGORY_SELECT_COPY.clearSelection)).toBeNull(),
    );
  });
});
