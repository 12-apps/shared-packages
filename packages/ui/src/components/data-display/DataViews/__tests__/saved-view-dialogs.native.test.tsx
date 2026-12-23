import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { pressWithMouse } from "../../../../__tests__/press.native";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { PANEL_DISMISS_ATTRIBUTE } from "../../../feedback/Dialog/Dialog.focus";
import { PT_BR_CONFIRM_ACTION_COPY } from "../../../../pt-BR.shared";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { EN_US_DATA_VIEWS_COPY } from "../../../../en-US.data-display";
import type { DataViewsCopy } from "../data-views-copy";
import {
  DataViewsCopyProvider,
  DeleteViewDialog,
  ManageViewsDialog,
  SaveViewModal,
} from "../data-views-core.native";
import type { DataViewColumn, DataViewState, FilterFieldConfig, SavedViewSummary } from "../data-views-types";

/**
 * FUT-7936: the three saved-view dialogs on native (save or edit, manage,
 * delete), under react-native-web, with the same test ids and words as the web.
 */

const copy = PT_BR_DATA_VIEWS_COPY;

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
  status: string;
}

const columns: DataViewColumn<Row>[] = [
  { id: "name", header: "Nome" },
  { id: "status", header: "Status" },
];

const fields: FilterFieldConfig<Row>[] = [
  { id: "status", label: "Status", options: [{ value: "ACTIVE", label: "Ativo" }] },
];

const changedState: DataViewState = { search: "", pills: { status: ["ACTIVE"] }, sortBy: [], visibleColumns: ["name"] };
const plainState: DataViewState = { search: "", pills: {}, sortBy: [], visibleColumns: ["name", "status"] };

const mine: SavedViewSummary = {
  id: "v1",
  name: "Pagos",
  description: "Só o que já entrou",
  state: plainState,
  shared: false,
  pinned: true,
  isDefault: true,
  isOwner: true,
};

const theirs: SavedViewSummary = {
  id: "v2",
  name: "Da equipe",
  description: null,
  state: plainState,
  shared: true,
  pinned: false,
  isDefault: false,
  isOwner: false,
};

function withUi(children: ReactNode, words: DataViewsCopy = copy): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={words}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

/** The text field inside an `Input`, wherever the test id lands. */
function fieldOf(testId: string): HTMLInputElement {
  const node = screen.getByTestId(testId);
  return (node.tagName === "INPUT" || node.tagName === "TEXTAREA" ? node : node.querySelector("input, textarea")) as HTMLInputElement;
}

function enterText(testId: string, value: string): void {
  fireEvent.change(fieldOf(testId), { target: { value } });
}

/** Nothing the dialog draws itself may be a way out: the header's close button is the only one. */
function expectNoSelfDrawnDismiss(): void {
  expect(document.querySelectorAll(`[${PANEL_DISMISS_ATTRIBUTE}]`)).toHaveLength(0);
}

/** The device's back button: React Native routes it, as Escape, through `Modal`'s `onRequestClose`. */
function pressBack(): void {
  fireEvent.keyUp(document, { key: "Escape", code: "Escape" });
}

function renderSave(over: Partial<React.ComponentProps<typeof SaveViewModal<Row>>> = {}) {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    withUi(
      <SaveViewModal<Row>
        open
        onClose={onClose}
        currentState={changedState}
        fields={fields}
        columns={columns}
        onSave={onSave}
        testIdPrefix="views"
        {...over}
      />,
    ),
  );
  return { onSave: (over.onSave as typeof onSave | undefined) ?? onSave, onClose };
}

describe("SaveViewModal (native)", () => {
  it("creates: titles itself for a new view, keeps save off until a name, and saves the trimmed payload", async () => {
    const { onSave } = renderSave();
    expect(screen.getByRole("heading", { name: copy.saveView.titleCreating })).toBeInTheDocument();
    const submit = screen.getByTestId("views-save-submit");
    expect(submit).toHaveTextContent(copy.saveView.submitCreating);
    expect(submit).toHaveAttribute("aria-disabled", "true");

    enterText("views-save-name", "   ");
    expect(screen.getByTestId("views-save-submit")).toHaveAttribute("aria-disabled", "true");

    enterText("views-save-name", "  Recusados ");
    enterText("views-save-description", " só os recusados ");
    fireEvent.click(screen.getByTestId("views-save-shared"));
    pressWithMouse(screen.getByTestId("views-save-default-row"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("views-save-submit"));
    });
    expect(onSave).toHaveBeenCalledWith({
      name: "Recusados",
      description: "só os recusados",
      shared: true,
      pinned: false,
      isDefault: true,
    });
  });

  it("edits: seeds the form from the view and says it saves changes", () => {
    renderSave({ editing: mine });
    expect(screen.getByRole("heading", { name: copy.saveView.titleEditing })).toBeInTheDocument();
    expect(fieldOf("views-save-name").value).toBe("Pagos");
    expect(fieldOf("views-save-description").value).toBe("Só o que já entrou");
    expect(screen.getByTestId("views-save-pinned")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("views-save-default")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("views-save-shared")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("views-save-submit")).toHaveTextContent(copy.saveView.submitEditing);
    expect(screen.getByTestId("views-save-submit")).not.toHaveAttribute("aria-disabled", "true");
  });

  it("a press on the row toggles its switch once, as the web label does", () => {
    renderSave();
    pressWithMouse(screen.getByTestId("views-save-pinned-row"));
    expect(screen.getByTestId("views-save-pinned")).toHaveAttribute("aria-checked", "true");
    pressWithMouse(screen.getByTestId("views-save-pinned-row"));
    expect(screen.getByTestId("views-save-pinned")).toHaveAttribute("aria-checked", "false");
  });

  it("summarises the filters and the hidden columns the view keeps", () => {
    renderSave();
    expect(within(screen.getByTestId("views-preview-filters")).getByText("Status: Ativo")).toBeInTheDocument();
    expect(within(screen.getByTestId("views-preview-columns")).getByText("Status")).toBeInTheDocument();
    expect(screen.queryAllByTestId("views-preview-empty")).toHaveLength(0);
  });

  it("warns when the view would keep nothing different", () => {
    renderSave({ currentState: plainState });
    expect(screen.getByTestId("views-preview-empty")).toHaveTextContent(copy.saveView.previewUnchanged);
  });

  it("holds the save button while saving, and shows a refused save's own reason", async () => {
    const save = { refuse: (_cause: unknown): void => {} };
    const onSave = vi.fn(() => new Promise<void>((_resolve, reject) => (save.refuse = reject)));
    renderSave({ onSave });
    enterText("views-save-name", "Pagos");
    act(() => {
      fireEvent.click(screen.getByTestId("views-save-submit"));
    });
    expect(screen.getByTestId("views-save-submit")).toHaveAttribute("aria-disabled", "true");
    await act(async () => save.refuse(new Error("Já existe uma visão com esse nome.")));
    expect(screen.getByTestId("views-save-error")).toHaveTextContent("Já existe uma visão com esse nome.");
    expect(screen.getByTestId("views-save-submit")).not.toHaveAttribute("aria-disabled", "true");
  });

  it("falls back to its own sentence when the refusal is not an Error", async () => {
    const onSave = vi.fn(() => Promise.reject("nope"));
    renderSave({ onSave });
    enterText("views-save-name", "Pagos");
    await act(async () => {
      fireEvent.click(screen.getByTestId("views-save-submit"));
    });
    await waitFor(() => expect(screen.getByTestId("views-save-error")).toHaveTextContent(copy.saveView.saveFailed));
  });

  it("falls back to its own sentence when the Error carries no message", async () => {
    const onSave = vi.fn(() => Promise.reject(new Error("")));
    renderSave({ onSave });
    enterText("views-save-name", "Pagos");
    await act(async () => {
      fireEvent.click(screen.getByTestId("views-save-submit"));
    });
    await waitFor(() => expect(screen.getByTestId("views-save-error")).toHaveTextContent(copy.saveView.saveFailed));
  });

  it("closes from cancel, the header close button and the back button, and draws no dismiss of its own", () => {
    const { onClose } = renderSave();
    expectNoSelfDrawnDismiss();
    fireEvent.click(screen.getByTestId("views-save-cancel"));
    fireEvent.click(screen.getByTestId("views-save-modal-close"));
    pressBack();
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});

describe("ManageViewsDialog (native)", () => {
  function renderManage(views: SavedViewSummary[], words: DataViewsCopy = copy) {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();
    render(
      withUi(
        <ManageViewsDialog
          open
          confirmCopy={PT_BR_CONFIRM_ACTION_COPY}
          onClose={onClose}
          views={views}
          onEdit={onEdit}
          onDelete={onDelete}
        />,
        words,
      ),
    );
    return { onEdit, onDelete, onClose };
  }

  it("says so when there is no view", () => {
    renderManage([]);
    expect(within(screen.getByTestId("views-manage-list")).getByText(copy.manageViews.empty)).toBeInTheDocument();
  });

  it("lists each view with its description and tags; someone else's is read-only", () => {
    renderManage([mine, theirs]);
    const own = screen.getByTestId("views-manage-row-v1");
    expect(within(own).getByText("Só o que já entrou")).toBeInTheDocument();
    expect(within(own).getByText(`${copy.manageViews.defaultTag} · Fixada`)).toBeInTheDocument();
    expect(screen.getByTestId("views-manage-edit-v1")).toBeInTheDocument();
    expect(screen.getByTestId("views-manage-delete-v1")).toBeInTheDocument();

    const other = screen.getByTestId("views-manage-row-v2");
    expect(within(other).getByText(`Compartilhada · ${copy.manageViews.otherUserTag}`)).toBeInTheDocument();
    expect(screen.queryAllByTestId("views-manage-edit-v2")).toHaveLength(0);
    expect(screen.queryAllByTestId("views-manage-delete-v2")).toHaveLength(0);
  });

  it("tags a view in the host's own words, not pt-BR literals", () => {
    const en = EN_US_DATA_VIEWS_COPY;
    renderManage([mine, theirs], en);
    expect(
      within(screen.getByTestId("views-manage-row-v1")).getByText(`${en.manageViews.defaultTag} · ${en.nav.pinnedTag}`),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("views-manage-row-v2")).getByText(`${en.nav.sharedTag} · ${en.manageViews.otherUserTag}`),
    ).toBeInTheDocument();
    expect(screen.queryAllByText(/Fixada|Compartilhada/)).toHaveLength(0);
  });

  it("edit hands the view back at once", () => {
    const { onEdit } = renderManage([mine]);
    fireEvent.click(screen.getByTestId("views-manage-edit-v1"));
    expect(onEdit).toHaveBeenCalledWith(mine);
  });

  it("deletes only after the confirm, which names the view", async () => {
    const { onDelete } = renderManage([mine]);
    fireEvent.click(screen.getByTestId("views-manage-delete-v1"));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText(copy.manageViews.deleteTitle)).toBeInTheDocument();
    expect(screen.getByTestId("confirm-action-description")).toHaveTextContent("Pagos");

    await act(async () => {
      fireEvent.click(screen.getByTestId("confirm-action-confirm-button"));
    });
    expect(onDelete).toHaveBeenCalledWith(mine);
  });

  it("a cancelled confirm deletes nothing", () => {
    const { onDelete } = renderManage([mine]);
    fireEvent.click(screen.getByTestId("views-manage-delete-v1"));
    fireEvent.click(screen.getByTestId("confirm-action-cancel-button"));
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("closes from the header close button and the back button, and draws no dismiss of its own", () => {
    const { onClose } = renderManage([mine]);
    expectNoSelfDrawnDismiss();
    fireEvent.click(screen.getByTestId("views-manage-dialog-close"));
    pressBack();
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("DeleteViewDialog (native)", () => {
  function renderDelete(view: SavedViewSummary | null, entityLabel?: string) {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const utils = render(withUi(<DeleteViewDialog view={view} onClose={onClose} onConfirm={onConfirm} entityLabel={entityLabel} />));
    return { ...utils, onClose, onConfirm };
  }

  it("draws nothing with no view", () => {
    renderDelete(null);
    expect(screen.queryAllByTestId("view-delete-modal")).toHaveLength(0);
  });

  it("names the view, says the records stay, and confirms with the view", () => {
    const { onConfirm } = renderDelete(mine, "Os pedidos");
    expect(screen.getByTestId("view-delete-target")).toHaveTextContent(copy.deleteView.target("Pagos"));
    expect(screen.getByText(copy.deleteView.rowsUnaffected("Os pedidos"))).toBeInTheDocument();
    expect(screen.queryAllByTestId("view-delete-shared")).toHaveLength(0);
    fireEvent.click(screen.getByTestId("view-delete-confirm"));
    expect(onConfirm).toHaveBeenCalledWith(mine);
  });

  it("warns apart when the view is shared, and names the records with the fallback", () => {
    renderDelete({ ...mine, shared: true });
    expect(screen.getByTestId("view-delete-shared")).toHaveTextContent(copy.deleteView.sharedWarning);
    expect(screen.getByText(copy.deleteView.rowsUnaffected(copy.deleteView.entityFallback))).toBeInTheDocument();
  });

  it("closes from cancel, the header close button and the back button, and draws no dismiss of its own", () => {
    const { onClose, onConfirm } = renderDelete(mine);
    expectNoSelfDrawnDismiss();
    fireEvent.click(screen.getByTestId("view-delete-cancel"));
    fireEvent.click(screen.getByTestId("view-delete-modal-close"));
    pressBack();
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
