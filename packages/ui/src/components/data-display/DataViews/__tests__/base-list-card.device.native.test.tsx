/**
 * FUT-7933: the native "Lista" row on a device. There a measuring slot takes
 * `overflow: "scroll"`, so Yoga lays its content out at its own width; a held
 * or stretched slot must drop it, or a squeezed title is laid out whole and
 * clips with no ellipsis. react-native-web is the renderer, with `Platform.OS`
 * named `ios`, so the device branch of the slot's style is what renders.
 */
import { act, render, screen } from "@testing-library/react";
import * as React from "react";
import type * as ReactNative from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { BaseListCard } from "../base-list-card.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { ListCardGroup } from "../list-card-group.native";

type Layout = (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
const layouts = vi.hoisted(() => new Map<string, Layout>());

/** A device by its name, and every View's `onLayout` recorded by testID. */
vi.mock("react-native", async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const { createElement, forwardRef } = await import("react");
  return {
    ...actual,
    Platform: { ...actual.Platform, OS: "ios" },
    View: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (typeof props.testID === "string" && typeof props.onLayout === "function") layouts.set(props.testID, props.onLayout as Layout);
      return createElement(actual.View as React.ElementType, { ...props, ref });
    }),
  };
});

vi.mock("../../../navigation/Link/useMove.native", () => ({ useMove: () => vi.fn() }));

afterEach(() => layouts.clear());

function lay(testID: string, width: number): void {
  const onLayout = layouts.get(testID);
  if (onLayout == null) throw new Error(`no onLayout recorded for ${testID}`);
  act(() => onLayout({ nativeEvent: { layout: { width, height: 40 } } }));
}

/** Track order: disclose, drag, select, leading, caption, meta, value, actions. */
const CAPTION = 4;
const META = 5;
const VALUE = 6;

/** react-native-web writes `overflow` as its two axes. */
const overflowOf = (testID: string): string => screen.getByTestId(testID).style.overflowX;
const widthOf = (testID: string): number => Number.parseFloat(screen.getByTestId(testID).style.width);

function list(title: string): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <ListCardGroup testID="list" metaColumns={2}>
          <BaseListCard
            testId="a"
            title={title}
            meta={[
              { label: "Mesa", value: "4" },
              { label: "Itens", value: "3" },
            ]}
            value="R$ 5,00"
          />
        </ListCardGroup>
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

describe("BaseListCard (native) on a device: only a measuring slot scrolls", () => {
  it("scrolls a caption while it measures and clips it once it is held to a narrower track", () => {
    render(list("Comanda 12 — mesa da varanda, perto da janela"));
    lay("list", 600);
    lay("a-line", 600);
    lay(`a-track-${META}-content`, 120);
    lay(`a-track-${VALUE}-content`, 64);
    expect(overflowOf(`a-track-${CAPTION}`)).toBe("scroll");
    lay(`a-track-${CAPTION}-content`, 900);
    expect(widthOf(`a-track-${CAPTION}`)).toBeLessThan(900);
    expect(overflowOf(`a-track-${CAPTION}`)).toBe("hidden");
  });

  it("clips the meta pairs once they are stretched over a wider rail", () => {
    render(list("Comanda 12"));
    lay("list", 1280);
    lay("a-line", 1280);
    lay(`a-track-${CAPTION}-content`, 90);
    lay(`a-track-${VALUE}-content`, 64);
    expect(overflowOf(`a-track-${META}`)).toBe("scroll");
    lay(`a-track-${META}-content`, 104);
    expect(widthOf(`a-track-${META}`)).toBeGreaterThan(104);
    expect(overflowOf(`a-track-${META}`)).toBe("hidden");
  });
});
