import { Box } from "@mui/material";
import { useLayoutEffect, useRef, type JSX, type ReactNode } from "react";

/**
 * The attribute a host puts on one empty inline element inside its `summary`
 * to say where the info node sits: right after the words it explains, in the
 * room that element holds (a few pixels wide, `aria-hidden`).
 */
export const SUMMARY_INFO_ANCHOR = "data-summary-info-anchor";

function Placed({ info, children }: { info: ReactNode; children: ReactNode }): JSX.Element {
  const wrap = useRef<HTMLDivElement | null>(null);
  const node = useRef<HTMLDivElement | null>(null);
  // The placing is its own chunk (the host's storefront holds its critical path to a byte
  // ceiling), so the node stays hidden until it lands; the wrapper never remounts what it holds.
  useLayoutEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    void import("./summary-info-follow").then(({ followAnchor }) => {
      if (!gone && wrap.current && node.current) stop = followAnchor(wrap.current, node.current);
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);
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
