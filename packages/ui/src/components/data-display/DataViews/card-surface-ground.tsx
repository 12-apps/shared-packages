import { alpha, useTheme, type Theme } from "@mui/material/styles/index.js";
import { useMemo, useState, type ReactNode } from "react";

import type { CardSurfaceProps } from "./card-surface";
import { CARD_SURFACE } from "./card-surface.metrics";
import { ReplaceTheme, themeOnFill } from "../../../provider/PageTheme";
import { pageAround, surfaceAround } from "../../../tokens/page-around";

/** What a row or tile knows of its own surface. `hoverWash`: it paints `action.hover` under the pointer, in place of its variant's own. */
interface SurfaceState extends Pick<CardSurfaceProps, "variant" | "selected"> {
  selectable: boolean;
  hoverWash?: boolean;
}

/** The see-through colour the surface paints at rest, as `cardSurfaceStyles` writes it; nothing where the Card's paper shows. */
function restWash({ variant, selected, selectable }: SurfaceState, theme: Theme): string | undefined {
  if (selectable && selected) return theme.palette.action.selected;
  if (variant === "ghost") return theme.palette.action.hover;
  if (variant === "text") return alpha(theme.palette.background.paper, 0);
  return variant === "glass" ? alpha(theme.palette.background.paper, CARD_SURFACE.glassFill) : undefined;
}

/** The one it paints under the pointer. */
function hoverWashOf({ variant, hoverWash }: SurfaceState, theme: Theme): string | undefined {
  if (hoverWash) return theme.palette.action.hover;
  return variant === "ghost" ? theme.palette.action.selected : undefined;
}

/**
 * The theme of what a row or tile holds. Its Card is a paper, and so starts its content on the page; but a selected,
 * quiet or hovered one paints a wash in the paper's place, and the surface around the card shows through that.
 *
 * `theme` is undefined on the plain page, where there is nothing to keep. `pointer` goes on the Card.
 */
export function useCardGround(state: SurfaceState): { theme: Theme | undefined; pointer: { onMouseEnter?: () => void; onMouseLeave?: () => void } } {
  const around = useTheme();
  const [over, setOver] = useState(false);
  const onSurface = surfaceAround(around) !== undefined;
  const rest = restWash(state, around);
  const hover = hoverWashOf(state, around);
  // A row on its paper, or on a glass pane of it, loses that under the pointer: only then does it stand on the surface.
  // The pane and the surface may lie on two sides of every ink, so the one is never held for both.
  const onPaper = rest === undefined || (state.variant === "glass" && !(state.selectable && state.selected));
  const takesPaperOff = onSurface && onPaper && hover !== undefined;
  const washes = onPaper ? [takesPaperOff && over ? hover : rest] : [rest, hover];
  const painted = washes.filter((wash) => wash !== undefined).join("|");
  const theme = useMemo(() => {
    if (!onSurface) return undefined;
    return painted === "" ? pageAround(around) : themeOnFill(around, { fills: painted.split("|") });
  }, [around, onSurface, painted]);
  return { theme, pointer: takesPaperOff ? { onMouseEnter: () => setOver(true), onMouseLeave: () => setOver(false) } : {} };
}

/** The content of a row or tile, inside its Card, under the theme {@link useCardGround} found. */
export function OnCardGround({ theme, children }: { theme: Theme | undefined; children: ReactNode }): React.JSX.Element {
  return theme ? <ReplaceTheme theme={theme}>{children}</ReplaceTheme> : <>{children}</>;
}
