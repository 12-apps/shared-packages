/**
 * A chip whose block is not drawn shows its step instead, on a device
 * (FUT-9322, left by part A): the browser's half falls back the same way.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REVEAL_SETTLE_MS } from "@12-apps/ui/utils";

import { useFormReveal, useInsets, type ChipTarget, type RevealBlockName } from "../scroll-area.native";

/** The reveals of a form that draws only the blocks named. */
function formDrawing(...drawn: RevealBlockName[]) {
  const { result, rerender } = renderHook(({ names }) => {
    const { chrome, bar, insets } = useInsets();
    const reveal = useFormReveal({ root: { current: null }, chrome, bar, insets });
    const blocks = Object.fromEntries(names.map((name) => [name, reveal.blockProps(name).revealKey]));
    return { reveal, blocks, step: reveal.stepProps.revealKey };
  }, { initialProps: { names: drawn } });
  return {
    get current() {
      return result.current;
    },
    draw: (...names: RevealBlockName[]) => rerender({ names }),
  };
}
const at = (block: RevealBlockName): ChipTarget => ({ block });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("a chip pressed on a device", () => {
  it("brings its own block into view, and leaves the step alone", () => {
    const form = formDrawing("limits");
    act(() => void form.current.reveal.followChip(at("limits"), "step"));
    expect(form.current.blocks.limits).toBeTypeOf("number");
    expect(form.current.step).toBeUndefined();
  });

  it("brings the step into view when its block is not drawn, until the move settles", () => {
    const form = formDrawing("limits");
    act(() => void form.current.reveal.followChip(at("window"), "step"));
    expect(form.current.step).toBeTypeOf("number");
    expect(form.current.blocks.limits).toBeUndefined();

    act(() => void vi.advanceTimersByTime(REVEAL_SETTLE_MS));
    expect(form.current.step).toBeUndefined();
  });

  it("a block drawn after the chip is followed no more does not move the form", () => {
    const form = formDrawing("limits");
    const held: { stop?: () => void } = {};
    act(() => void (held.stop = form.current.reveal.followChip(at("window"), "step") ?? undefined));
    act(() => held.stop?.());
    form.draw("limits", "window");
    expect(form.current.blocks).toEqual({ limits: undefined, window: undefined });
  });

  it("takes the step's key back when the chip is followed no more", () => {
    const form = formDrawing("limits");
    const held: { stop?: () => void } = {};
    act(() => void (held.stop = form.current.reveal.followChip(at("window"), "step") ?? undefined));
    expect(form.current.step).toBeTypeOf("number");
    act(() => held.stop?.());
    expect(form.current.step).toBeUndefined();
  });
});
