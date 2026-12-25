import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "./test-utils";
import { ThemeProvider, createTheme } from "../../../../mui/styles";

import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsTableBase } from "../DataViewsTableBase";
import { emptyViewState, type DataViewColumn, type DataViewPersistence, type SavedViewSummary } from "../data-views-types";

/**
 * "Atualizar visão" previews what it saves (FUT-7943, F35): the modal read the
 * view's STORED state while the save sent the LIVE one, so a changed sort
 * previewed "Nada foi alterado" and then saved the sort anyway.
 */

interface Row extends Record<string, unknown> {
  id: string;
  nome: string;
  valor: number;
}

const columns: DataViewColumn<Row>[] = [
  { id: "nome", header: "Nome", accessor: "nome" },
  { id: "valor", header: "Valor", accessor: "valor" },
];

const todas: SavedViewSummary = {
  id: "todas",
  name: "Todas",
  description: null,
  state: emptyViewState(["nome", "valor"]),
  shared: false,
  pinned: false,
  isDefault: false,
  isOwner: true,
};

describe("DataViewsTableBase: the Atualizar visão preview (web)", () => {
  it("names the changed sort it is about to save", async () => {
    const persistence: DataViewPersistence = {
      create: vi.fn(async () => ({ ok: true as const })),
      update: vi.fn(async () => ({ ok: true as const })),
      remove: vi.fn(async () => ({ ok: true as const })),
    };
    render(
      <ThemeProvider theme={createTheme()}>
        <DataViewsTableBase<Row>
          persistence={persistence}
          router={{ syncViewParam: vi.fn(), refresh: vi.fn() }}
          rows={[{ id: "1", nome: "Ana", valor: 10 }]}
          columns={columns}
          fields={[]}
          getRowId={(row) => row.id}
          views={[todas]}
          initialViewId="todas"
          sortFields={[{ value: "valor", label: "Valor" }]}
          dataTestId="lista"
          testIdPrefix="lista"
        />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByTestId("lista-display-trigger"));
    fireEvent.click(await screen.findByTestId("lista-display-tab-sort"));
    fireEvent.click(await screen.findByTestId("lista-sort-dir-desc"));
    const update = screen.getByTestId("lista-display-save");
    await waitFor(() => expect(update).not.toHaveAttribute("aria-disabled", "true"));
    expect(update).toHaveTextContent(PT_BR_DATA_VIEWS_COPY.nav.update);
    fireEvent.click(update);

    const modal = await screen.findByTestId("lista-views-save-modal");
    expect(modal).toHaveTextContent("Valor (decrescente)");
    expect(modal).not.toHaveTextContent(PT_BR_DATA_VIEWS_COPY.saveView.previewUnchanged);

    fireEvent.click(screen.getByTestId("lista-views-save-submit"));
    await waitFor(() =>
      expect(persistence.update).toHaveBeenCalledWith(
        "todas",
        expect.objectContaining({ state: expect.objectContaining({ sortBy: [{ id: "valor", dir: "desc" }] }) }),
      ),
    );
  });
});
