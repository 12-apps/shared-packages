import { act, cleanup, render } from "@testing-library/react";
import { View, type LayoutChangeEvent } from "react-native";
import { afterEach, describe, expect, it } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { toOverflowFields, useFilterOverflow, type MeasureProps } from "../data-views-overflow.native";
import type { FilterFieldConfig, RangeFieldConfig } from "../data-views-types";

/**
 * FUT-9086: pressing a quick chip that is ON the bar must not send it to
 * "Mais". The press applies a filter, so "Limpar" joins the cluster and costs
 * the bar room; the keep-what-fits loop then skipped the chip (now too wide for
 * what was left) and kept the narrower "Data" in its slot. Now the chip is
 * held and the ladder takes its next rung to pay for "Limpar". The bar is the
 * `QuickFiltersSticky` story's: one chip, one pill, two ranges, three fields
 * behind "Mais", export on.
 */
type Row = Record<string, unknown>;
const OPTIONS = [{ value: "Pendente", label: "Pendente" }];
const FIELDS: FilterFieldConfig<Row>[] = [
  { id: "pagamento", label: "Pagamento", options: OPTIONS },
  { id: "situacao", label: "Situação", options: OPTIONS, inMore: true },
  { id: "metodo", label: "Método", options: OPTIONS, inMore: true },
  { id: "cliente", label: "Cliente", options: OPTIONS, inMore: true },
];
const RANGES = [
  { id: "data", label: "Data", kind: "day", accessor: () => "" },
  { id: "valor", label: "Valor", kind: "number", accessor: () => 0 },
] as RangeFieldConfig<Row>[];
const QUICK = [{ id: "pendente", label: "Pagamento pendente", fieldId: "pagamento", value: "Pendente", count: 4 }];
const BAR = toOverflowFields(FIELDS, RANGES, QUICK);
const CHIP = "quick:pendente";
const PRESSED = { pagamento: ["Pendente"] };

function layoutEvent(width: number): LayoutChangeEvent {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } } as unknown as LayoutChangeEvent;
}

interface Probe {
  inline: string[];
  rung: { compactControls: boolean; counterHidden: boolean; clearAllHidden: boolean };
  bar?: MeasureProps;
  strip?: MeasureProps;
  search?: MeasureProps;
  counter?: MeasureProps;
}

function Bar({ pills, probe }: { pills: Record<string, string[]>; probe: Probe }): null {
  const split = useFilterOverflow(BAR, pills, {}, false, true, true);
  probe.inline = split.inline.map((field) => field.id);
  probe.rung = split;
  probe.bar = split.measureProps;
  probe.strip = split.stripMeasureProps;
  probe.search = split.searchMeasureProps;
  probe.counter = split.counterMeasureProps;
  return null;
}

/**
 * A drawn bar: `rest` is what it draws beside its strip with the labels on;
 * icons save `compactSave` px of it (100 unless set) and hiding the counter
 * `counterSave` more (60 unless set). `counter` is the counter text's own
 * width, reported shown or hidden, when the bar measures it.
 */
interface Drawn {
  width: number;
  search: number;
  rest: number;
  compactSave?: number;
  counterSave?: number;
  counter?: number;
}

/** Hands the strip its layout for the rung on screen until the rung stops moving. */
function settle(probe: Probe, drawn: Drawn): void {
  for (let pass = 0; pass < 6; pass += 1) {
    const { compactControls, counterHidden } = probe.rung;
    const rest =
      drawn.rest - (compactControls ? (drawn.compactSave ?? 100) : 0) - (counterHidden ? (drawn.counterSave ?? 60) : 0);
    act(() => probe.strip?.onLayout(layoutEvent(drawn.width - rest)));
    const { counter } = drawn;
    if (counter !== undefined) act(() => probe.counter?.onLayout(layoutEvent(counter)));
  }
}

/**
 * The bar's inline controls before and after the chip is pressed, each once the
 * layout settled; `after` is how the pressed bar draws, when that differs.
 */
function press(drawn: Drawn, after: Drawn = drawn): { idle: string[]; pressed: string[]; rung: Probe["rung"] } {
  const probe: Probe = { inline: [], rung: { compactControls: false, counterHidden: false, clearAllHidden: false } };
  const view = (pills: Record<string, string[]>) => (
    <UiProvider>
      <View>
        <Bar pills={pills} probe={probe} />
      </View>
    </UiProvider>
  );
  const { rerender } = render(view({}));
  act(() => probe.search?.onLayout(layoutEvent(drawn.search)));
  act(() => probe.bar?.onLayout(layoutEvent(drawn.width)));
  settle(probe, drawn);
  const idle = probe.inline;
  rerender(view(PRESSED));
  settle(probe, after);
  return { idle, pressed: probe.inline, rung: probe.rung };
}

afterEach(cleanup);

describe("a pressed quick chip keeps its slot on the bar (FUT-9086)", () => {
  it.each([
    { width: 610, search: 200, rest: 200 },
    { width: 650, search: 200, rest: 220 },
    { width: 1050, search: 600, rest: 220 },
  ])("at $width px the chip pressed on the bar stays on it", (drawn) => {
    const { idle, pressed } = press(drawn);
    expect(idle).toContain(CHIP);
    expect(pressed).toContain(CHIP);
  });

  it("when the chip and Data cannot both stay, Data goes to Mais first", () => {
    const { idle, pressed } = press({ width: 800, search: 200, rest: 160 });
    expect(idle).toEqual(expect.arrayContaining([CHIP, "data"]));
    expect(pressed).toContain(CHIP);
    expect(pressed).not.toContain("data");
  });

  it("at 390 px a chip already in Mais stays in Mais when pressed", () => {
    const { idle, pressed } = press({ width: 390, search: 200, rest: 220 });
    expect(idle).not.toContain(CHIP);
    expect(pressed).not.toContain(CHIP);
  });

  it("at 1280 px the pressed chip stays on the bar", () => {
    const { idle, pressed } = press({ width: 1280, search: 600, rest: 200 });
    expect(idle).toContain(CHIP);
    expect(pressed).toContain(CHIP);
  });

  /**
   * The story's own geometry, read off the native storybook: the bar's row is
   * the viewport less 48 px, the search box 300 px, the counter "20 de 20"
   * 53 px, and the row beside the strip 335 px labelled, 221 px with icons,
   * 149 px with icons and no counter (FUT-9078 rounds 3 and 4). From 600 to 640 px the search is already a lupa, so
   * keeping the chip with "Limpar" needs the counter's rung, which the bar has
   * never drawn until then.
   */
  const story = (viewport: number): Drawn => ({
    width: viewport - 48,
    search: 300,
    rest: 335,
    compactSave: 114,
    counterSave: 72,
    counter: 53,
  });
  // Pressed, the counter reads "13 de 20", 3 px narrower than "20 de 20".
  const pressedStory = (viewport: number): Drawn => ({ ...story(viewport), rest: 332, counterSave: 69, counter: 50 });

  it.each([600, 610, 620, 630, 640, 650, 660])("at %i px in the story the chip pressed stays on the bar", (viewport) => {
    const { idle, pressed } = press(story(viewport), pressedStory(viewport));
    expect(idle).toContain(CHIP);
    expect(pressed).toContain(CHIP);
  });

  /**
   * FUT-9078 round 4, the whole pressed bar against base, read off the native
   * storybook in 2 px steps (light and dark draw alike). Up to 590 the chip is
   * in "Mais" and is pressed from there: it stays there, and the bar is base's
   * (F4). From 668 the chip, "Limpar" and the counter all fit, and base keeps
   * them: the hold must take no rung (F5). In between, base sent the chip to
   * "Mais" (FUT-9086); the chip stays, paid for by rungs 5 and 6.
   */
  const steps = (from: number, to: number): number[] =>
    Array.from({ length: (to - from) / 2 + 1 }, (_, index) => from + index * 2);
  const rows = [
    ...steps(580, 590).map((viewport) => ({ viewport, chip: false, data: true, limpar: true, counter: true })),
    ...steps(592, 666).map((viewport) => ({ viewport, chip: true, data: false, limpar: false, counter: false })),
    ...steps(668, 680).map((viewport) => ({ viewport, chip: true, data: false, limpar: true, counter: true })),
  ];
  it.each(rows)(
    "at $viewport px in the story the pressed bar is chip=$chip Data=$data Limpar=$limpar counter=$counter",
    ({ viewport, chip, data, limpar, counter }) => {
      const { idle, pressed, rung } = press(story(viewport), pressedStory(viewport));
      expect(idle.includes(CHIP)).toBe(chip);
      expect({ chip: pressed.includes(CHIP), data: pressed.includes("data") }).toEqual({ chip, data });
      expect({ limpar: !rung.clearAllHidden, counter: !rung.counterHidden }).toEqual({ limpar, counter });
    },
  );
});
