import { SUMMARY_INFO_ANCHOR } from "./summary-info";

/** Put `info` over the anchor inside `wrap`, or hide it while there is none to measure. */
function place(wrap: HTMLElement, info: HTMLElement): void {
  const anchor = wrap.querySelector<HTMLElement>(`[${SUMMARY_INFO_ANCHOR}]`);
  const { style } = info;
  if (!anchor) {
    style.visibility = "hidden";
    return;
  }
  const from = wrap.getBoundingClientRect();
  const at = anchor.getBoundingClientRect();
  style.left = `${at.left - from.left}px`;
  style.top = `${at.top - from.top}px`;
  style.minWidth = `${at.width}px`;
  style.height = `${at.height}px`;
  style.visibility = "visible";
}

/**
 * Keep `info` over the summary's anchor: placed now, and again whenever the
 * wrapper's size moves (a line wraps) or its words change (the fee arrives
 * with a different width). Written straight to the node, with no state and no
 * render. Returns the way to stop.
 */
export function followAnchor(wrap: HTMLElement, info: HTMLElement): () => void {
  const measure = (): void => place(wrap, info);
  measure();
  const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
  resize?.observe(wrap);
  const words = new MutationObserver(measure);
  words.observe(wrap, { childList: true, subtree: true, characterData: true });
  return () => {
    resize?.disconnect();
    words.disconnect();
  };
}
