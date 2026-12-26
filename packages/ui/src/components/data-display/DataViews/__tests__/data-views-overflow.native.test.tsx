import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { estimateWidth, pricesFor, RESERVED } from "../data-views-overflow-costs";
import { toOverflowFields, useFilterOverflow, type MeasureProps } from "../data-views-overflow.native";
import type { FilterFieldConfig } from "../data-views-types";

/**
 * FUT-7820: the native filter-bar split. The ladder is the web's
 * (`useOverflowArrangement`); what is native is where the width comes from
 * (the bar's layout event, through `measureProps`) and what the prices scale
 * with (the system font scale times the theme's density).
 */

/** The reader's font scale, as the system's text size setting gives it. */
const reader = vi.hoisted(() => ({ fontScale: 1 }));

vi.mock("react-native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-native")>();
  return { ...actual, useWindowDimensions: () => ({ ...actual.useWindowDimensions(), fontScale: reader.fontScale }) };
});

/** `onLayout` under react-native-web is read from one ResizeObserver and the offset box; jsdom lays nothing out. */
const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: HTMLElement, width: number): void {
  Object.defineProperty(element, "offsetWidth", { configurable: true, value: width });
  Object.defineProperty(element, "offsetHeight", { configurable: true, value: 40 });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

type Row = { status: string };
const LABELS = ["Status", "Canal", "Pagamento", "Entregador", "Mesa"];
const FIELDS: FilterFieldConfig<Row>[] = LABELS.map((label) => ({
  id: label.toLowerCase(),
  label,
  options: [{ value: "a", label: "A" }],
}));
const ALL = toOverflowFields(FIELDS, []);
/** A bar width at which the "N de N" counter's room decides one pill. */
const COUNTER_WIDTH = 820;
/** A bar width at which Exportar and the counter each decide a pill, even with the other on the bar. */
const DEFAULTS_WIDTH = 940;

interface BarProps {
  frozen?: boolean;
  hasExport?: boolean;
  showCounter?: boolean;
  /** Call the hook with neither `hasExport` nor `showCounter`, so their defaults decide. */
  defaults?: boolean;
}

function Bar({ defaults = false, ...props }: BarProps): React.JSX.Element {
  return defaults ? <DefaultBar /> : <ArgumentBar {...props} />;
}

function DefaultBar(): React.JSX.Element {
  return <SplitView split={useFilterOverflow(ALL, {}, {})} />;
}

function ArgumentBar({ frozen = false, hasExport = false, showCounter = false }: BarProps): React.JSX.Element {
  return <SplitView split={useFilterOverflow(ALL, {}, {}, frozen, hasExport, showCounter)} />;
}

function SplitView({ split }: { split: ReturnType<typeof useFilterOverflow<Row>> }): React.JSX.Element {
  // Says which layout width the hook was handed, so a test can wait for it.
  const [laid, setLaid] = useState(0);
  const onLayout = (event: LayoutChangeEvent): void => {
    split.measureProps.onLayout(event);
    setLaid(event.nativeEvent.layout.width);
  };
  return (
    <View testID="bar" ref={split.measureProps.ref} onLayout={onLayout}>
      <Text testID="laid">{String(laid)}</Text>
      <Text testID="inline">{split.inline.map((field) => field.label).join(" ")}</Text>
      <Text testID="overflow">{split.overflow.map((field) => field.label).join(" ")}</Text>
    </View>
  );
}

function inlineCount(): number {
  const text = screen.getByTestId("inline").textContent ?? "";
  return text === "" ? 0 : text.split(" ").length;
}

/** Render the bar at a density and a system font scale, lay it out at `width`, and answer how many pills stayed inline. */
async function inlineAt(width: number, density?: number, fontScale = 1, bar: BarProps = {}): Promise<number> {
  reader.fontScale = fontScale;
  render(
    <UiProvider theme={density === undefined ? undefined : { density }}>
      <Bar {...bar} />
    </UiProvider>,
  );
  layOut(screen.getByTestId("bar"), width);
  await waitFor(() => expect(screen.getByTestId("laid")).toHaveTextContent(String(width)));
  const count = inlineCount();
  cleanup();
  return count;
}

describe("useFilterOverflow (native)", () => {
  beforeAll(() => vi.stubGlobal("ResizeObserver", LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => {
    reader.fontScale = 1;
    cleanup();
  });

  it("keeps every pill inline until the bar has been laid out", () => {
    render(
      <UiProvider>
        <Bar />
      </UiProvider>,
    );
    expect(inlineCount()).toBe(LABELS.length);
    expect(screen.getByTestId("overflow")).toHaveTextContent("");
  });

  it("reads the bar's width from its layout event and sheds what does not fit", async () => {
    render(
      <UiProvider>
        <Bar />
      </UiProvider>,
    );
    layOut(screen.getByTestId("bar"), 320);
    await waitFor(() => expect(screen.getByTestId("overflow").textContent).not.toBe(""));
    expect(inlineCount()).toBeLessThan(LABELS.length);
  });

  it("sheds more pills at a larger system font scale", async () => {
    const atOne = await inlineAt(1000);
    const atLarge = await inlineAt(1000, undefined, 1.5);
    expect(atOne).toBeGreaterThan(0);
    expect(atLarge).toBeLessThan(atOne);
  });

  it("leaves room for Exportar when the bar has it, shedding sooner than a bar without it", async () => {
    const without = await inlineAt(700);
    const withExport = await inlineAt(700, undefined, 1, { hasExport: true });
    expect(without).toBeGreaterThan(0);
    expect(withExport).toBeLessThan(without);
  });

  it("leaves room for the counter when the bar shows it, shedding sooner than a bar without it", async () => {
    const without = await inlineAt(COUNTER_WIDTH);
    const withCounter = await inlineAt(COUNTER_WIDTH, undefined, 1, { showCounter: true });
    expect(without).toBeGreaterThan(0);
    expect(withCounter).toBeLessThan(without);
  });

  it("assumes Exportar and the counter are on the bar when the caller does not say", async () => {
    const assumed = await inlineAt(DEFAULTS_WIDTH, undefined, 1, { defaults: true });
    expect(assumed).toBe(await inlineAt(DEFAULTS_WIDTH, undefined, 1, { hasExport: true, showCounter: true }));
    // Each assumption costs a pill here on its own, so dropping either default shows.
    expect(assumed).toBeLessThan(await inlineAt(DEFAULTS_WIDTH, undefined, 1, { hasExport: true }));
    expect(assumed).toBeLessThan(await inlineAt(DEFAULTS_WIDTH, undefined, 1, { showCounter: true }));
  });

  it("sheds more pills at a roomier theme density", async () => {
    const atNormal = await inlineAt(1000);
    const atRoomy = await inlineAt(1000, 1.5);
    expect(atRoomy).toBeLessThan(atNormal);
  });

  it("holds its answer while a control is open, and re-splits when it closes", async () => {
    const { rerender } = render(
      <UiProvider>
        <Bar />
      </UiProvider>,
    );
    const bar = screen.getByTestId("bar");
    layOut(bar, 900);
    await waitFor(() => expect(inlineCount()).toBeGreaterThan(0));
    const wide = inlineCount();
    rerender(
      <UiProvider>
        <Bar frozen />
      </UiProvider>,
    );
    layOut(bar, 320);
    expect(inlineCount()).toBe(wide);
    rerender(
      <UiProvider>
        <Bar />
      </UiProvider>,
    );
    await waitFor(() => expect(inlineCount()).toBeLessThan(wide));
  });
});

/**
 * FUT-7943 F14/F15: the native strip scrolls, so what the ladder keeps must fit
 * the strip the bar DREW — the row less what it drew beside the strip, and the
 * keyword box at the width it drew — or "Mais" ends up past the strip's edge.
 */
function DrawnBar({ wide }: { wide: boolean }): React.JSX.Element {
  const split = useFilterOverflow(ALL, {}, {}, false, wide, wide);
  const parts: [string, string][] = [
    ["inline", split.inline.map((field) => field.label).join(" ")],
    ["overflow", String(split.overflow.length)],
    ["compact", String(split.compactControls)],
    ["collapsed", String(split.searchCollapsed)],
  ];
  return (
    <View testID="bar" {...split.measureProps}>
      <View testID="strip" {...split.stripMeasureProps} />
      <View testID="search" {...split.searchMeasureProps} />
      {parts.map(([id, text]) => (
        <Text key={id} testID={id}>
          {text}
        </Text>
      ))}
    </View>
  );
}

/** What the bar keeps in its strip, priced as the test draws it: the box, each pill and "Mais", 8px apart. */
function keptWidth(search: number): number {
  const gap = RESERVED.betweenControls;
  const price = pricesFor(1);
  const text = (id: string): string => screen.getByTestId(id).textContent ?? "";
  const pills = text("inline") === "" ? [] : text("inline").split(" ");
  const box = text("collapsed") === "true" ? price.searchIcon : search;
  const more = text("compact") === "true" ? price.overflowButtonCompact : price.overflowButton;
  const shed = text("overflow") === "0" ? 0 : gap + more;
  return pills.reduce((sum, label) => sum + gap + estimateWidth(1, label, 0), box) + shed;
}

/** Draw the bar at `row`, its strip at `strip` and its keyword box at `search`, and answer what the strip must hold. */
async function keptAt(row: number, strip: number, search: number, wide = false): Promise<number> {
  render(
    <UiProvider>
      <DrawnBar wide={wide} />
    </UiProvider>,
  );
  layOut(screen.getByTestId("search"), search);
  layOut(screen.getByTestId("strip"), strip);
  layOut(screen.getByTestId("bar"), row);
  await waitFor(() => expect(screen.getByTestId("overflow")).not.toHaveTextContent(/^0$/));
  // Flush the effects that file each drawn width under the rung it was drawn at.
  await act(async () => undefined);
  await act(async () => undefined);
  return keptWidth(search);
}

describe("useFilterOverflow (native): priced as drawn", () => {
  beforeAll(() => vi.stubGlobal("ResizeObserver", LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(cleanup);

  it("keeps only what fits the strip when the rest of the row drew wider than its estimate", async () => {
    // Estimated, Exibir and the chrome leave the strip 536; drawn, they leave it 400.
    expect(await keptAt(700, 400, 200)).toBeLessThanOrEqual(400);
  });

  it("prices the keyword box at the width it drew, not at its 200px floor", async () => {
    expect(await keptAt(700, 536, 330)).toBeLessThanOrEqual(536);
  });

  it("takes rung 2 with a labelled Mais, so the label it keeps fits the strip", async () => {
    // With the counter and Exportar, as estimated: rung 2 re-splits with an 80px
    // "Mais", and reading that price back un-took the rung — the bar drew a
    // labelled 136px "Mais" where 80 was priced.
    expect(await keptAt(716, 388, 300, true)).toBeLessThanOrEqual(388);
  });
});

/**
 * FUT-9055: a width is filed under the rung that DREW it. The bar below lays
 * out as the real one does: its strip takes the row less what the rung draws
 * beside it (Exibir labelled or not, the counter or not), and only after the
 * render that took the rung. Filing the old rung's width under the new one, at
 * 390 px, priced "no counter" with the counter still on screen: the pressed
 * quick chip shed into "Mais", came back and shed again (CI job 160046207888).
 */
const QUICK = [{ id: "fechadas", label: "Fechadas", fieldId: "status", value: "a" }];
const CHIP_ONLY = toOverflowFields<Row>([], [], QUICK);

/**
 * How many layout events each measured view of `ChipBar` has received.
 * react-native-web reads a layout inside a `setTimeout(0)` (`UIManager.measure`),
 * which `act` does not wait for, so a pass that did not wait for its event let
 * it land passes later: the pre-press strip width (drawn with the counter) then
 * arrived after the press had taken the no-counter rung and was filed under it,
 * a width no bar on screen drew (FUT-9078).
 */
const delivered: Record<string, number> = {};

/** `measure` with its layout events counted under `id`. */
function counted(id: string, measure: MeasureProps): MeasureProps {
  return {
    ref: measure.ref,
    onLayout: (event) => {
      measure.onLayout(event);
      delivered[id] = (delivered[id] ?? 0) + 1;
    },
  };
}

/** Lay `id` out at `width` and wait for its layout event, as a real layout pass delivers it before the next one. */
async function layOutAndDeliver(id: string, width: number): Promise<void> {
  const before = delivered[id] ?? 0;
  layOut(screen.getByTestId(id), width);
  await waitFor(() => expect(delivered[id] ?? 0).toBeGreaterThan(before));
}

function ChipBar({ pressed }: { pressed: boolean }): React.JSX.Element {
  const split = useFilterOverflow(CHIP_ONLY, pressed ? { status: ["a"] } : {}, {}, false, false, true);
  const state = { inline: split.inline.length, compact: split.compactControls, counterHidden: split.counterHidden };
  return (
    <View testID="bar" {...counted("bar", split.measureProps)}>
      <View testID="strip" {...counted("strip", split.stripMeasureProps)} />
      <View testID="search" {...counted("search", split.searchMeasureProps)} />
      <Text testID="state">{JSON.stringify(state)}</Text>
    </View>
  );
}

/** What the bar draws beside its strip at a rung, as the 390 px harness drew it. */
function restAt(state: { compact: boolean; counterHidden: boolean }): number {
  if (!state.compact) return 158;
  return state.counterHidden ? 80 : 146;
}

describe("useFilterOverflow (native): a drawn width is the rung's that drew it", () => {
  beforeAll(() => vi.stubGlobal("ResizeObserver", LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(cleanup);

  it("keeps a pressed quick chip on the bar while the rungs settle at 390 px", async () => {
    const ROW = 358;
    const { rerender } = render(
      <UiProvider>
        <ChipBar pressed={false} />
      </UiProvider>,
    );
    const read = (): { inline: number; compact: boolean; counterHidden: boolean } =>
      JSON.parse(screen.getByTestId("state").textContent ?? "{}");
    /** The layout pass after a render: the strip takes what the drawn rung leaves it. */
    const settle = async (): Promise<number[]> => {
      const seen: number[] = [];
      for (let pass = 0; pass < 12; pass += 1) {
        await layOutAndDeliver("strip", ROW - restAt(read()));
        await act(async () => undefined);
        seen.push(read().inline);
      }
      return seen;
    };
    await layOutAndDeliver("search", 300);
    await layOutAndDeliver("bar", ROW);
    await settle();
    expect(read().inline).toBe(1);
    rerender(
      <UiProvider>
        <ChipBar pressed />
      </UiProvider>,
    );
    await act(async () => undefined);
    const inline = [read().inline, ...(await settle())];
    // Never shed, not even for one frame: the chip is on the bar at every pass.
    expect(inline).toEqual(inline.map(() => 1));
  });
});
