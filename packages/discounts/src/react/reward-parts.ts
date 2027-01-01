"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";

import { useElementWidth } from "./kind-field";
import { FALLBACK_PART_PX, type RewardMeasure } from "./reward-parts.types";

/** A browser's half of the reward's measuring (`reward-parts.types`; a device's is `reward-parts.native.ts`). */

const PART_SELECTOR = '[data-testid^="total-form-field-comboReward-item-"]';

/**
 * A part's width with its label on ONE line: a hidden, unwrapped clone of it,
 * measured beside it so it inherits the same type.
 */
function naturalWidth(part: HTMLElement): number {
  const clone = part.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, {
    position: "absolute",
    visibility: "hidden",
    width: "auto",
    minWidth: "0",
    flex: "none",
    whiteSpace: "nowrap",
  });
  (part.parentElement ?? document.body).appendChild(clone);
  const width = clone.getBoundingClientRect().width;
  clone.remove();
  return width;
}

/**
 * The width the three equal parts need, measured off the toggle the first time
 * it is on screen — the theme decides the type size and the padding, so a
 * figure typed here would be wrong in the next density mode. Parts are equal,
 * so the widest label sizes all three; the group's own padding and gaps are
 * added on top.
 */
function useTogglePartsWidth(box: RefObject<HTMLElement | null>, count: number): number {
  const [measured, setMeasured] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (measured !== null || box.current === null) return;
    const parts = [...box.current.querySelectorAll<HTMLElement>(PART_SELECTOR)];
    const group = parts[0]?.parentElement;
    if (parts.length === 0 || !group) return;
    const widest = Math.max(...parts.map(naturalWidth));
    if (widest <= 0) return;
    const style = getComputedStyle(group);
    const chrome =
      (parseFloat(style.paddingLeft) || 0) +
      (parseFloat(style.paddingRight) || 0) +
      (parseFloat(style.columnGap) || 0) * (parts.length - 1);
    // +1 px a part: sub-pixel widths round the other way often enough to wrap.
    setMeasured(Math.ceil((widest + 1) * parts.length + chrome));
  });
  return measured ?? count * FALLBACK_PART_PX;
}

/** The box's width and what its `count` equal parts need, both read off the page. */
export function useRewardParts(count: number): RewardMeasure<{ ref: RefObject<HTMLDivElement | null> }> {
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box);
  const needed = useTogglePartsWidth(box, count);
  return { measureProps: { ref: box }, width, needed };
}
