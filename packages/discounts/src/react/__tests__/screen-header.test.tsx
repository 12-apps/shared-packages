// @vitest-environment jsdom
/** The list header's controls (FUT-9322, moved to a file of their own): the explainer, the export, the create button. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dashboard } from "@12-apps/ui/layout/Dashboard";

import { completeWebCopy } from "../copy-fallback";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountListItem } from "../row";
import { HeaderControls } from "../screen-header";

const exportRows = vi.hoisted(() => vi.fn());
vi.mock("@12-apps/ui/utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@12-apps/ui/utils")>()),
  exportRows,
}));

const COPY = completeWebCopy(PT_BR_DISCOUNTS_WEB_COPY, "pt-BR");
const ROWS = [{ id: "d0" }, { id: "d1" }] as DiscountListItem[];

function mount() {
  const onCreate = vi.fn();
  render(
    <Dashboard>
      <HeaderControls rows={ROWS} copy={COPY} onCreate={onCreate} />
    </Dashboard>,
  );
  return onCreate;
}

afterEach(() => {
  cleanup();
  exportRows.mockClear();
});

describe("the list header's controls", () => {
  it("the explainer opens what the screen says about discounts", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: COPY.screen.aboutTitle }));
    expect(await screen.findByText(COPY.screen.aboutBody)).toBeTruthy();
  });

  it.each([
    ["CSV (.csv)", "csv"],
    ["JSON (.json)", "json"],
  ])("%s exports the rows it was given", async (label, format) => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: COPY.screen.exportAction }));
    fireEvent.click(await screen.findByText(label));
    expect(exportRows).toHaveBeenCalledTimes(1);
    expect(exportRows).toHaveBeenCalledWith(format, ROWS, expect.any(Array), COPY.screen.exportFileName);
  });

  it("the create button asks for a new discount", () => {
    const onCreate = mount();
    expect(screen.getByTestId("new-discount-button").textContent).toContain(COPY.screen.create);
    fireEvent.click(screen.getByTestId("new-discount-button"));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});
