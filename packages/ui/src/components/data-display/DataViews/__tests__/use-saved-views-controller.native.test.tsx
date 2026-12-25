import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsCopyProvider, useSavedViewsController } from "../data-views-core.native";
import { emptyViewState, type DataViewPersistence, type DataViewRouter, type SavedViewSummary } from "../data-views-types";

/** FUT-7929: the saved-views controller, with no MUI and no DOM, under react-native-web. */

const columnIds = ["cliente", "estado"];

const pagos: SavedViewSummary = {
  id: "v1",
  name: "Pagos",
  description: null,
  state: { ...emptyViewState(columnIds), pills: { estado: ["pago"] } },
  shared: false,
  pinned: false,
  isDefault: false,
  isOwner: true,
};

function wrapper({ children }: { children: ReactNode }): React.JSX.Element {
  return <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>;
}

function setup(persistence: Partial<DataViewPersistence> = {}) {
  const router: DataViewRouter = { syncViewParam: vi.fn(), refresh: vi.fn() };
  const store: DataViewPersistence = {
    create: vi.fn(async () => ({ ok: true as const })),
    update: vi.fn(async () => ({ ok: true as const })),
    remove: vi.fn(async () => ({ ok: true as const })),
    ...persistence,
  };
  const hook = renderHook(() => useSavedViewsController(store, router, columnIds, [pagos], undefined, undefined), { wrapper });
  return { ...hook, router, store };
}

const payload = { name: "Recusados", description: "", shared: false, pinned: false, isDefault: false };

describe("useSavedViewsController (native)", () => {
  it("applies a saved view, syncs the param, and goes back to the main view", () => {
    const { result, router } = setup();
    act(() => result.current.applyView(pagos));
    expect(result.current.applied.pills).toEqual({ estado: ["pago"] });
    expect(result.current.activeViewName).toBe("Pagos");
    expect(router.syncViewParam).toHaveBeenLastCalledWith("v1");

    act(() => result.current.selectMain());
    expect(result.current.applied).toEqual(emptyViewState(columnIds));
    expect(router.syncViewParam).toHaveBeenLastCalledWith(null);
  });

  it("saves the live state as a new view, then closes the modal and refreshes", async () => {
    const { result, router, store } = setup();
    act(() => result.current.openCreate());
    expect(result.current.saveOpen).toBe(true);
    result.current.currentRef.current = { ...emptyViewState(columnIds), search: "ana" };

    await act(() => result.current.handleSave(payload));

    expect(store.create).toHaveBeenCalledWith(expect.objectContaining({ name: "Recusados", state: expect.objectContaining({ search: "ana" }) }));
    expect(result.current.saveOpen).toBe(false);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("updates the applied view with the live state from Atualizar visão", async () => {
    const { result, router, store } = setup();
    act(() => result.current.applyView(pagos));
    result.current.currentRef.current = { ...emptyViewState(columnIds), search: "ana" };
    act(() => result.current.openUpdate(pagos));
    expect(result.current.saveOpen).toBe(true);

    await act(() => result.current.handleSave({ ...payload, name: "Pagos" }));

    expect(store.update).toHaveBeenCalledWith("v1", expect.objectContaining({ state: expect.objectContaining({ search: "ana" }) }));
    expect(result.current.saveOpen).toBe(false);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("previews what each button saves: the live state from Atualizar visão, the stored one from Editar", () => {
    const { result } = setup();
    act(() => result.current.applyView(pagos));
    result.current.currentRef.current = { ...emptyViewState(columnIds), search: "ana" };

    act(() => result.current.openUpdate(pagos));
    expect(result.current.stateToSave()).toEqual(expect.objectContaining({ search: "ana" }));
    act(() => result.current.closeSave());

    act(() => result.current.openEdit(pagos));
    expect(result.current.stateToSave()).toEqual(pagos.state);
  });

  it("keeps a view's stored state when Editar renames it", async () => {
    const { result, store } = setup();
    act(() => result.current.applyView(pagos));
    result.current.currentRef.current = { ...emptyViewState(columnIds), search: "ana" };
    act(() => result.current.openEdit(pagos));

    await act(() => result.current.handleSave({ ...payload, name: "Pagos e conferidos" }));

    expect(store.update).toHaveBeenCalledWith(
      "v1",
      expect.objectContaining({ name: "Pagos e conferidos", state: expect.objectContaining({ pills: { estado: ["pago"] }, search: "" }) }),
    );
  });

  it("forgets the update mode once the modal closes, so a later Editar keeps the stored state", async () => {
    const { result, store } = setup();
    act(() => result.current.openUpdate(pagos));
    act(() => result.current.closeSave());
    result.current.currentRef.current = { ...emptyViewState(columnIds), search: "ana" };
    act(() => result.current.openEdit(pagos));

    await act(() => result.current.handleSave({ ...payload, name: "Pagos" }));

    expect(store.update).toHaveBeenCalledWith("v1", expect.objectContaining({ state: expect.objectContaining({ search: "" }) }));
  });

  it("deletes a view and refreshes", async () => {
    const { result, router, store } = setup();
    await act(() => result.current.handleDelete(pagos));
    expect(store.remove).toHaveBeenCalledWith("v1");
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(result.current.mutationError).toBeNull();
  });

  it("shows a refused change in the host's words, refreshes nothing, and clears it", async () => {
    const { result, router } = setup({
      remove: vi.fn(async () => ({ ok: false as const, error: "Sem permissão" })),
      update: vi.fn(async () => ({ ok: false as const, error: "Visão bloqueada" })),
    });
    await act(() => result.current.handleDelete(pagos));
    expect(result.current.mutationError).toBe("Sem permissão");

    await act(() => result.current.patchView(pagos, { pinned: true }));
    expect(result.current.mutationError).toBe("Visão bloqueada");
    expect(router.refresh).not.toHaveBeenCalled();

    act(() => result.current.clearMutationError());
    expect(result.current.mutationError).toBeNull();
  });

  it("falls back to its own sentence when the host refuses with an empty reason", async () => {
    const { result, router } = setup({
      remove: vi.fn(async () => ({ ok: false as const, error: "" })),
    });
    await act(() => result.current.handleDelete(pagos));
    expect(result.current.mutationError).toBe(PT_BR_DATA_VIEWS_COPY.nav.saveFailed);
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
