import { afterEach, describe, expect, it, vi } from "vitest";

import { pillNames, triggerText } from "../../../layout/ContentToolbar/MultiSelectDropdown.base";
import { viewStateKey } from "../data-views-dirty";
import { pillText } from "../data-views-overflow-costs";
import { describeViewState } from "../data-views-preview";
import {
  assertBoundPill,
  boundFieldId,
  mergeState,
  patchBoundState,
  readScopes,
  scopePicks,
  stateWithPicks,
} from "../data-views-scope-picks.core";
import type { ScopeConfig } from "../data-views-scopes.core";
import { coerceViewState, type DataViewState, type FilterFieldConfig } from "../data-views-types";
import { urlSliceKey } from "../data-views-url-echo";
import { fromDataViewStateWire, toDataViewStateWire } from "../data-views-wire";
import { dataViewStateWireSchema } from "../data-views-wire-schema";

/** FUT-8568: more than one active scope, and the pill bound to them. The rules, with no renderer. */

const SCOPES: ScopeConfig[] = [
  { id: "all", label: "Todos" },
  { id: "wait", label: "Aguardando pgto" },
  { id: "prep", label: "Em preparo" },
  { id: "cancelled", label: "Cancelados" },
];

const BOUND: FilterFieldConfig<Record<string, unknown>> = {
  id: "situacao",
  label: "Situação",
  bindsScopes: true,
  options: [
    { value: "wait", label: "Aguardando pgto" },
    { value: "prep", label: "Em preparo" },
    { value: "cancelled", label: "Cancelado" },
  ],
};

const state = (over: Partial<DataViewState> = {}): DataViewState => ({
  search: "",
  pills: {},
  ranges: {},
  sortBy: [],
  visibleColumns: ["pedido"],
  ...over,
});

afterEach(() => vi.unstubAllEnvs());

describe("scopePicks", () => {
  it("reads none, one and several, in the declared order and once each", () => {
    expect(scopePicks(SCOPES, state())).toEqual([]);
    expect(scopePicks(SCOPES, state({ scopes: ["prep", "wait", "prep"] }))).toEqual(["wait", "prep"]);
  });

  it("reads a view a one-scope host saved: its id is the one pick, its first scope is none", () => {
    expect(scopePicks(SCOPES, state({ scope: "wait" }))).toEqual(["wait"]);
    expect(scopePicks(SCOPES, state({ scope: "all" }))).toEqual([]);
  });

  it("drops an id the table no longer declares, when it reads", () => {
    const stored = state({ scopes: ["archived", "prep"] });
    expect(scopePicks(SCOPES, stored)).toEqual(["prep"]);
    expect(stored.scopes).toEqual(["archived", "prep"]);
    expect(scopePicks(SCOPES, state({ scope: "archived" }))).toEqual([]);
  });
});

describe("stateWithPicks", () => {
  it("stores one pick in today's `scope`, several in `scopes`, none in neither", () => {
    const from = state({ scope: "wait", scopes: ["wait"] });
    expect(stateWithPicks(SCOPES, from, [])).toEqual(state());
    expect(stateWithPicks(SCOPES, from, ["prep"])).toEqual(state({ scope: "prep" }));
    expect(stateWithPicks(SCOPES, from, ["prep", "wait"])).toEqual(state({ scopes: ["wait", "prep"] }));
  });
});

describe("readScopes", () => {
  it("gives a table with no bound pill today's query part, and the state itself", () => {
    const stored = state({ scope: "wait", pills: { situacao: ["x"] } });
    expect(readScopes(SCOPES, undefined, stored)).toEqual({ state: stored, part: { scope: "wait" }, tab: "wait", unknown: false });
    expect(readScopes(SCOPES, undefined, stored).state).toBe(stored);
    expect(readScopes([], undefined, state()).part).toEqual({});
    expect(readScopes(SCOPES, undefined, state({ scope: "archived" }))).toMatchObject({ part: { scope: "all" }, unknown: true });
  });

  it("gives a bound table a list that is always there, and the tab to light", () => {
    expect(readScopes(SCOPES, "situacao", state())).toMatchObject({ part: { scopes: [] }, tab: "all", unknown: false });
    expect(readScopes(SCOPES, "situacao", state({ scope: "prep" }))).toMatchObject({ part: { scopes: ["prep"] }, tab: "prep" });
    const two = readScopes(SCOPES, "situacao", state({ scopes: ["prep", "wait"] }));
    expect(two).toMatchObject({ part: { scopes: ["wait", "prep"] }, tab: null, unknown: false });
    expect(two.part).not.toHaveProperty("scope");
  });

  it("never lets the bound pill's own id travel in `pills`", () => {
    const stale = state({ pills: { situacao: ["Em aberto"], pagamento: ["pago"] } });
    expect(readScopes(SCOPES, "situacao", stale).state.pills).toEqual({ pagamento: ["pago"] });
  });
});

describe("patchBoundState", () => {
  it("writes the bound pill to the scopes and leaves the other pills alone", () => {
    const next = patchBoundState(SCOPES, "situacao", state({ scope: "wait", pills: { pagamento: ["pago"] } }), ({ pills }) => ({
      pills: { ...pills, situacao: [...(pills.situacao ?? []), "prep"] },
    }));
    expect(next).toEqual(state({ scopes: ["wait", "prep"], pills: { pagamento: ["pago"] } }));
  });

  it("empties the scopes when a patch empties the pills, as Limpar does", () => {
    expect(patchBoundState(SCOPES, "situacao", state({ scopes: ["wait", "prep"] }), { search: "", pills: {}, ranges: {} })).toEqual(state());
  });

  it("does not rewrite a stored id it no longer knows when another control changes", () => {
    const stored = state({ scopes: ["archived", "wait"] });
    expect(patchBoundState(SCOPES, "situacao", stored, { search: "ana" }).scopes).toEqual(["archived", "wait"]);
    const pill = patchBoundState(SCOPES, "situacao", stored, ({ pills }) => ({ pills: { ...pills, pagamento: ["pago"] } }));
    expect(pill.scopes).toEqual(["archived", "wait"]);
  });
});

describe("the URL and the saved view", () => {
  it("replaces the whole selection: a one-scope URL drops the list, and a list drops the one", () => {
    const url = { search: "", pills: {}, ranges: {}, sortBy: [] };
    expect(scopePicks(SCOPES, mergeState(state({ scopes: ["wait", "prep"] }), { ...url, scope: "cancelled" }))).toEqual(["cancelled"]);
    expect(scopePicks(SCOPES, mergeState(state({ scope: "wait" }), { ...url, scopes: [] }))).toEqual([]);
    expect(scopePicks(SCOPES, mergeState(state({ scopes: ["wait", "prep"] }), url))).toEqual(["wait", "prep"]);
  });

  it("knows its own query coming back, whichever of the two keys the host reads the URL into", () => {
    const slice = { search: "", pills: {}, ranges: {}, sortBy: [] };
    expect(urlSliceKey({ ...slice, scopes: ["wait"] })).toBe(urlSliceKey({ ...slice, scope: "wait" }));
    expect(urlSliceKey({ ...slice, scopes: [] })).toBe(urlSliceKey(slice));
    expect(urlSliceKey({ ...slice, scopes: ["prep", "wait"] })).toBe(urlSliceKey({ ...slice, scopes: ["wait", "prep"] }));
    expect(urlSliceKey({ ...slice, scopes: ["wait", "prep"] })).not.toBe(urlSliceKey({ ...slice, scope: "wait" }));
  });

  it("flags several scopes as an unsaved change, and their order as none", () => {
    expect(viewStateKey(state({ scopes: ["wait", "prep"] }))).not.toBe(viewStateKey(state({ scope: "wait" })));
    expect(viewStateKey(state({ scopes: ["wait", "prep"] }))).toBe(viewStateKey(state({ scopes: ["prep", "wait"] })));
    expect(viewStateKey(state({ scopes: ["wait"] }))).toBe(viewStateKey(state({ scope: "wait" })));
  });

  it("stores and reads several scopes, and adds no key to a view that has none", () => {
    const many = state({ scopes: ["wait", "prep"] });
    const wire = toDataViewStateWire(many);
    expect(dataViewStateWireSchema.parse(wire)).toEqual(wire);
    expect(coerceViewState(fromDataViewStateWire(wire), []).scopes).toEqual(["wait", "prep"]);
    expect(coerceViewState({ scopes: ["wait", 3] }, []).scopes).toEqual(["wait"]);
    expect(coerceViewState(state({ scope: "wait" }), [])).not.toHaveProperty("scopes");
  });
});

describe("the pill's words", () => {
  it("draws two names, counts the rest, and tells a screen reader every one", () => {
    const closed = { label: "Situação", options: BOUND.options, allLabel: "Todos", selected: new Set(["wait", "cancelled"]) };
    expect(triggerText({ ...closed, namesSelection: true }).triggerLabel).toBe("Aguardando pgto, Cancelado");
    expect(triggerText(closed)).toEqual({ triggerLabel: "Aguardando pgto (+1)", names: undefined });
    expect(triggerText({ ...closed, selected: new Set<string>(), namesSelection: true })).toEqual({ triggerLabel: "Todos", names: undefined });
    expect(pillNames("Situação", ["wait", "prep"], BOUND.options)).toEqual({ text: "Situação: Aguardando pgto, Em preparo", fullName: undefined });
    expect(pillNames("Situação", ["wait", "prep", "cancelled"], BOUND.options)).toEqual({
      text: "Situação: Aguardando pgto, Em preparo (+1)",
      fullName: "Situação: Aguardando pgto, Em preparo, Cancelado",
    });
  });

  it("prices the bar for the names the bound pill draws, and an ordinary pill as before", () => {
    const field = { id: "situacao", label: "Situação", group: "pill" as const, pill: BOUND };
    expect(pillText(field, ["wait", "prep"])).toBe("Situação: Aguardando pgto, Em preparo");
    expect(pillText({ ...field, pill: { ...BOUND, bindsScopes: undefined } }, ["wait", "prep"])).toBe("Situação: 2");
  });

  it("names the scopes in the save dialog's preview", () => {
    expect(describeViewState(state({ scopes: ["wait", "prep"] }), [BOUND], []).filters).toEqual(["Situação: Aguardando pgto, Em preparo"]);
    expect(describeViewState(state({ scope: "cancelled" }), [BOUND], []).filters).toEqual(["Situação: Cancelado"]);
    expect(describeViewState(state({ scope: "all" }), [BOUND], []).filters).toEqual([]);
  });
});

describe("assertBoundPill", () => {
  const withOptions = (...ids: string[]) => [{ ...BOUND, options: ids.map((value) => ({ value, label: value })) }];

  it("accepts exactly the declared scopes after the first", () => {
    expect(boundFieldId([BOUND])).toBe("situacao");
    expect(boundFieldId([{ ...BOUND, bindsScopes: undefined }])).toBeUndefined();
    expect(() => assertBoundPill(SCOPES, [BOUND])).not.toThrow();
  });

  it("refuses a value that is no scope, a scope with no value, the first scope, and a second bound pill", () => {
    expect(() => assertBoundPill(SCOPES, withOptions("wait", "prep", "cancelled", "ghost"))).toThrow(/ghost/);
    expect(() => assertBoundPill(SCOPES, withOptions("wait", "prep"))).toThrow(/cancelled/);
    expect(() => assertBoundPill(SCOPES, withOptions("all", "wait", "prep", "cancelled"))).toThrow(/all/);
    expect(() => assertBoundPill(SCOPES, [BOUND, { ...BOUND, id: "outra" }])).toThrow(/outra/);
  });

  it("never throws in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => assertBoundPill(SCOPES, withOptions("ghost"))).not.toThrow();
  });
});
