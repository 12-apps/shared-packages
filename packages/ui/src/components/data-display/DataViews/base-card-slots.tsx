"use client";

import { type ReactNode } from "react";

import { Box } from "../../../mui/Box";

/**
 * The two slots of a `BaseCard` that hold what the caller gives it. Split from
 * `base-card` at the size gate; the caption, the overlays and the shell stay
 * there.
 */

/**
 * Media region: fills the tile above the caption; centers `imageFallback` when
 * there is no image so title-only entities still fill the ratio box and mixed
 * grids stay aligned.
 *
 * A fallback has a size of its own (an icon, an avatar) and is never squeezed
 * below it: `auto` is a flex item's content height, but only while the item is
 * no scroll container, hence `clip` and not `hidden`. (`min-content` is no
 * substitute: Firefox reads it as 0 here.) A picture has no such size: it is
 * cropped to whatever room there is.
 * Chromium leaves its natural height out of the tile's minimum by itself;
 * `contain` says so, since CSS lets a browser size this slot from its content.
 */
export function CardMedia({
  image,
  imageFallback,
}: {
  image?: ReactNode;
  imageFallback?: ReactNode;
}): React.JSX.Element {
  return (
    <Box
      sx={{
        flex: 1,
        ...(image == null
          ? { minHeight: "auto", overflow: "clip" }
          : { minHeight: 0, contain: "size", overflow: "hidden" }),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 1,
        "& img": { width: "100%", height: "100%", objectFit: "cover" },
      }}
    >
      {image ?? imageFallback}
    </Box>
  );
}

/**
 * The body slot (chips/meta); fills remaining space when there is no media, and
 * is never squeezed below its content: the tile grows instead. `auto` needs
 * `clip` for that, as in {@link CardMedia}.
 */
export function CardBodyContent({
  children,
  fill,
  topGap,
}: {
  children: ReactNode;
  fill: boolean;
  topGap: number;
}): React.JSX.Element {
  return (
    <Box
      sx={{
        flex: fill ? 1 : "none",
        minHeight: "auto",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 0.75,
        mt: topGap,
        overflow: "clip",
      }}
    >
      {children}
    </Box>
  );
}
