import { Box } from "@mui/material";
import { useCallback, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from "react";

/**
 * The attribute a host puts on one empty inline element inside its `summary`
 * to say where the info node sits: right after the words it explains, in the
 * room that element holds (a few pixels wide, `aria-hidden`).
 */
export const SUMMARY_INFO_ANCHOR = "data-summary-info-anchor";

interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where the anchor is, in the wrapper's own coordinates; null while there is none to measure. */
function placeOf(wrap: HTMLElement | null): Place | null {
  const anchor = wrap?.querySelector<HTMLElement>(`[${SUMMARY_INFO_ANCHOR}]`);
  if (!wrap || !anchor) return null;
  const from = wrap.getBoundingClientRect();
  const at = anchor.getBoundingClientRect();
  return { left: at.left - from.left, top: at.top - from.top, width: at.width, height: at.height };
}

function samePlace(a: Place | null, b: Place | null): boolean {
  if (a === null || b === null) return a === b;
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

function Placed({ info, children }: { info: ReactNode; children: ReactNode }): JSX.Element {
  const wrap = useRef<HTMLDivElement | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const measure = useCallback(() => setPlace((was) => {
    const now = placeOf(wrap.current);
    return samePlace(was, now) ? was : now;
  }), []);
  // After every render: the summary's words change under the wrapper (the fee arrives, a line wraps).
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
      <Box
        data-testid="list-summary-info"
        sx={{ position: "absolute", left: place?.left ?? 0, top: place?.top ?? 0, minWidth: place?.width, height: place?.height, display: "flex", alignItems: "center", justifyContent: "center", visibility: place === null ? "hidden" : "visible" }}
      >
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
