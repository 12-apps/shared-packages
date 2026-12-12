import { Box } from "@mui/material";
import { useCallback, useLayoutEffect, useRef, type JSX, type ReactNode } from "react";

/**
 * The attribute a host puts on one empty inline element inside its `summary`
 * to say where the info node sits: right after the words it explains, in the
 * room that element holds (a few pixels wide, `aria-hidden`).
 */
export const SUMMARY_INFO_ANCHOR = "data-summary-info-anchor";

/** Put `info` over the anchor inside `wrap`, or hide it while there is none to measure. */
function place(wrap: HTMLElement | null, info: HTMLElement | null): void {
  const anchor = wrap?.querySelector<HTMLElement>(`[${SUMMARY_INFO_ANCHOR}]`);
  if (!wrap || !info) return;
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

function Placed({ info, children }: { info: ReactNode; children: ReactNode }): JSX.Element {
  const wrap = useRef<HTMLDivElement | null>(null);
  const node = useRef<HTMLDivElement | null>(null);
  const measure = useCallback(() => place(wrap.current, node.current), []);
  // After every render (the summary's words change under the wrapper: the fee arrives, a line wraps)
  // and whenever the wrapper's width moves. Written straight to the node: no state, no second render.
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    if (!wrap.current || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(wrap.current);
    return () => watch.disconnect();
  }, [measure]);
  return (
    <Box ref={wrap} data-testid="list-summary-info-host" sx={{ position: "relative" }}>
      {children}
      {/* A sibling of the toggle, never inside it: a control inside a button is invalid, and a screen reader reads it as one. */}
      <Box ref={node} data-testid="list-summary-info" sx={{ position: "absolute", display: "flex", alignItems: "center", justifyContent: "center", visibility: "hidden" }}>
        {info}
      </Box>
    </Box>
  );
}

/**
 * Draws a host's `info` node (a control that explains the summary, such as an
 * (i) button) beside the summary, outside whatever button wraps it. The node
 * is placed over the room the summary's `SUMMARY_INFO_ANCHOR` element holds,
 * so it stays glued to the words it follows when they wrap. Absent `info` ⇒
 * the children as they are, with no wrapper.
 */
export function BesideSummary({ info, children }: { info?: ReactNode; children: ReactNode }): JSX.Element {
  if (info === undefined || info === null || info === false) return <>{children}</>;
  return <Placed info={info}>{children}</Placed>;
}
