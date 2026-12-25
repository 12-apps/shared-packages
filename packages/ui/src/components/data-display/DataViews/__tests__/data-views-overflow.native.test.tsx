import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect, useRef, useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { estimateWidth, pricesFor, RESERVED } from "../data-views-overflow-costs";
import { toOverflowFields, useDrawnRest, useFilterOverflow, useStripDrawn } from "../data-views-overflow.native";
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
 * FUT-9075: a strip width is filed only under the rung the bar had committed
 * when the strip laid out. Filing it under a rung tracked one effect late put
 * the width drawn at one rung under the other, both ways: on the harness the
 * "Fechadas" quick chip left and rejoined the bar after every press, and the
 * bar settled on whichever rung the last mis-filing favoured.
 */
function RestProbe({ rung, row }: { rung: string; row: number }): React.JSX.Element {
  const committed = useRef(rung);
  const strip = useStripDrawn(committed);
  const drawn = useDrawnRest(row, strip.drawn);
  // As `useFilterOverflow` does: the rung this commit draws.
  useLayoutEffect(() => {
    committed.current = rung;
  }, [rung]);
  return (
    <View>
      <View testID="strip" {...strip.measureProps} />
      <Text testID="drawn">{JSON.stringify(drawn)}</Text>
    </View>
  );
}

describe("useFilterOverflow (native): each drawn width under its own rung", () => {
  beforeAll(() => vi.stubGlobal("ResizeObserver", LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(cleanup);

  const drawn = (): unknown => JSON.parse(screen.getByTestId("drawn").textContent ?? "{}");

  it("files nothing for a rung whose strip has not laid out, and keeps each rung's own width", async () => {
    const { rerender } = render(<RestProbe rung="labelled|counter" row={700} />);
    layOut(screen.getByTestId("strip"), 500);
    await waitFor(() => expect(drawn()).toEqual({ "labelled|counter": 200 }));

    // The bar takes the compact rung: the strip has not laid out at it yet.
    rerender(<RestProbe rung="compact|counter" row={700} />);
    await act(async () => undefined);
    expect(drawn()).toEqual({ "labelled|counter": 200 });

    layOut(screen.getByTestId("strip"), 560);
    await waitFor(() => expect(drawn()).toEqual({ "labelled|counter": 200, "compact|counter": 140 }));

    // Back at the labelled rung: the compact strip's width is not refiled under it.
    rerender(<RestProbe rung="labelled|counter" row={700} />);
    await act(async () => undefined);
    expect(drawn()).toEqual({ "labelled|counter": 200, "compact|counter": 140 });
  });
});
