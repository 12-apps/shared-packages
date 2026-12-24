import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { toOverflowFields, useFilterOverflow } from "../data-views-overflow.native";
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

function Bar({ frozen = false, hasExport = false }: { frozen?: boolean; hasExport?: boolean }): React.JSX.Element {
  const split = useFilterOverflow(ALL, {}, {}, frozen, hasExport, false);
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
async function inlineAt(width: number, density?: number, fontScale = 1, hasExport = false): Promise<number> {
  reader.fontScale = fontScale;
  render(
    <UiProvider theme={density === undefined ? undefined : { density }}>
      <Bar hasExport={hasExport} />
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
    const withExport = await inlineAt(700, undefined, 1, true);
    expect(without).toBeGreaterThan(0);
    expect(withExport).toBeLessThan(without);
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
