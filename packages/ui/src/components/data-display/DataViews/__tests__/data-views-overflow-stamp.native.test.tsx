import { act, cleanup, render, screen } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { afterEach, describe, expect, it } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { toOverflowFields, useFilterOverflow, type MeasureProps } from "../data-views-overflow.native";
import type { FilterFieldConfig } from "../data-views-types";

/**
 * FUT-9078: a drawn width is filed under the rung that was on screen when its
 * layout event came, not when the effect filing it ran. A layout event the
 * renderer delivers after a commit and before that commit's passive effects
 * flush (react-native-web reads layouts in a `setTimeout`, React flushes a
 * default-lane commit's effects in a later task) re-stamped the shared
 * `measuredAt` ref, and the pending effect filed the previous event's width
 * under the newer rung.
 */
type Row = { status: string };
const LABELS = ["Status", "Canal", "Pagamento", "Entregador", "Mesa"];
const FIELDS: FilterFieldConfig<Row>[] = LABELS.map((label) => ({
  id: label.toLowerCase(),
  label,
  options: [{ value: "a", label: "A" }],
}));
const QUICK = [{ id: "fechadas", label: "Fechadas", fieldId: "status", value: "a" }];
const BAR = toOverflowFields<Row>(FIELDS, [], QUICK);

/** What the bar draws beside its strip at a rung, as the 390 px harness drew it. */
function restAt(state: { compactControls: boolean; counterHidden: boolean }): number {
  if (!state.compactControls) return 158;
  return state.counterHidden ? 80 : 146;
}

function layoutEvent(width: number): LayoutChangeEvent {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } } as unknown as LayoutChangeEvent;
}

/** The bar's measure handlers and its row width, as the last render handed them out. */
interface Probe {
  row: number;
  frames: number[];
  bar?: MeasureProps;
  strip?: MeasureProps;
  search?: MeasureProps;
}

/**
 * The bar with a pressed chip. Each time a commit takes a new rung, its strip's
 * layout event (what that rung leaves the strip) is delivered from a layout
 * effect: after the commit, before its passive effects.
 */
function RacingBar({ probe }: { probe: Probe }): React.JSX.Element {
  const split = useFilterOverflow(BAR, { status: ["a"] }, {}, false, false, true);
  probe.bar = split.measureProps;
  probe.strip = split.stripMeasureProps;
  probe.search = split.searchMeasureProps;
  probe.frames.push(split.inline.length);
  const rung = `${split.compactControls}|${split.counterHidden}`;
  const seen = useRef(rung);
  useLayoutEffect(() => {
    if (seen.current === rung) return;
    seen.current = rung;
    split.stripMeasureProps.onLayout(layoutEvent(probe.row - restAt(split)));
  });
  return <Text testID="rung">{rung}</Text>;
}

/** Lay the strip out at what the rung on screen leaves it, once per pass. */
async function settle(probe: Probe): Promise<void> {
  for (let pass = 0; pass < 4; pass += 1) {
    const [compact, hidden] = (screen.getByTestId("rung").textContent ?? "").split("|");
    const state = { compactControls: compact === "true", counterHidden: hidden === "true" };
    act(() => probe.strip?.onLayout(layoutEvent(probe.row - restAt(state))));
    await act(async () => undefined);
  }
}

describe("useFilterOverflow (native): a width is filed under the rung its event saw", () => {
  afterEach(cleanup);

  it("keeps no more than a 358 px bar holds when a layout lands before the commit's effects", async () => {
    const probe: Probe = { row: 800, frames: [] };
    render(
      <UiProvider>
        <View>
          <RacingBar probe={probe} />
        </View>
      </UiProvider>,
    );
    act(() => probe.search?.onLayout(layoutEvent(300)));
    act(() => probe.bar?.onLayout(layoutEvent(800)));
    await settle(probe);
    const from = probe.frames.length;
    probe.row = 358;
    act(() => probe.bar?.onLayout(layoutEvent(358)));
    await act(async () => undefined);
    await settle(probe);
    // At 358 px the bar holds the pressed chip and nothing beside it (the rung's
    // settled answer); filing the 800 px strip under the 358 px rung priced the
    // rest of the row below zero and kept four controls for a frame.
    expect(Math.max(...probe.frames.slice(from))).toBeLessThanOrEqual(1);
  });
});
