import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ThemeProvider, createTheme } from "../../../../mui/styles";
import { EN_US_DATA_VIEWS_COPY } from "../../../../en-US.data-display";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { PT_BR_CONFIRM_ACTION_COPY } from "../../../../pt-BR.shared";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import type { DataViewsCopy } from "../data-views-copy";
import type { DataViewState, SavedViewSummary } from "../data-views-types";
import { ManageViewsDialog } from "../ManageViewsDialog";

/**
 * FUT-7936: the web "Gerenciar visões" rows take their pinned and shared tags
 * from the host's copy (`copy.nav`), so pt-BR reads as it always did and
 * another language reads its own words.
 */

const state: DataViewState = { search: "", pills: {}, sortBy: [], visibleColumns: ["name"] };

const mine: SavedViewSummary = {
  id: "v1",
  name: "Pagos",
  description: null,
  state,
  shared: false,
  pinned: true,
  isDefault: true,
  isOwner: true,
};

const theirs: SavedViewSummary = {
  id: "v2",
  name: "Da equipe",
  description: null,
  state,
  shared: true,
  pinned: false,
  isDefault: false,
  isOwner: false,
};

function renderManage(words: DataViewsCopy): void {
  render(
    <ThemeProvider theme={createTheme()}>
      <DataViewsCopyProvider copy={words}>
        <ManageViewsDialog
          open
          confirmCopy={PT_BR_CONFIRM_ACTION_COPY}
          onClose={vi.fn()}
          views={[mine, theirs]}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          testIdPrefix="views"
        />
      </DataViewsCopyProvider>
    </ThemeProvider>,
  );
}

describe("ManageViewsDialog tags", () => {
  it("keeps the pt-BR words the dialog always showed", () => {
    renderManage(PT_BR_DATA_VIEWS_COPY);
    expect(within(screen.getByTestId("views-manage-row-v1")).getByText("Padrão · Fixada")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("views-manage-row-v2")).getByText(`Compartilhada · ${PT_BR_DATA_VIEWS_COPY.manageViews.otherUserTag}`),
    ).toBeInTheDocument();
  });

  it("tags a view in the host's own words, not pt-BR literals", () => {
    const en = EN_US_DATA_VIEWS_COPY;
    renderManage(en);
    expect(
      within(screen.getByTestId("views-manage-row-v1")).getByText(`${en.manageViews.defaultTag} · ${en.nav.pinnedTag}`),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("views-manage-row-v2")).getByText(`${en.nav.sharedTag} · ${en.manageViews.otherUserTag}`),
    ).toBeInTheDocument();
    expect(screen.queryAllByText(/Fixada|Compartilhada/)).toHaveLength(0);
  });
});
