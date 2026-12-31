import MuiTooltip from "@mui/material/Tooltip/index.js";
import { keyframes, useTheme } from "@mui/material/styles/index.js";
import type { CSSObject, Theme } from "@mui/material/styles/index.js";
import React from "react";

import { TOOLTIP_EDGE, TOOLTIP_GLASS_PAPER, TOOLTIP_GLOW, TOOLTIP_MAX_WIDTH, TOOLTIP_WEIGHT, tooltipSize } from "./Tooltip.metrics";
import type { TooltipProps } from "./Tooltip.types";
import { bubbleWords } from "./bubble-words";
import { type BubblePaint, bubblePaint, type BubbleRequest } from "../../../tokens/bubble";
import { rem, rems, sxRem } from "../../../tokens/relative";

// It grows and never fades: the words would read under the theme's number at the peak.
const pulseAnimation = keyframes`
  0% {
    transform: scale(1);
  }
  70% {
    transform: scale(1.05);
  }
  100% {
    transform: scale(1);
  }
`;

const sizeStyles = (
  size?: string,
): { fontSize: (theme: Theme) => string; padding: (theme: Theme) => string } => {
  const { fontSize, paddingY, paddingX } = tooltipSize(size);
  return { fontSize: sxRem(fontSize), padding: (theme) => rems(theme, paddingY, paddingX) };
};

type Variant = NonNullable<TooltipProps["variant"]>;

const GROUNDS: Record<Variant, BubbleRequest> = {
  default: { ground: "inverse" },
  dark: { ground: "inverse" },
  light: { ground: "white", edge: TOOLTIP_EDGE },
  glass: { ground: "glass", paper: TOOLTIP_GLASS_PAPER, edge: TOOLTIP_EDGE },
};

/** The bubble's colours, in the theme around its trigger. */
const bubbleColors = (theme: Theme, variant: Variant, glow: boolean): BubblePaint =>
  bubblePaint(theme, { ...GROUNDS[variant], glow: glow ? TOOLTIP_GLOW.alpha : undefined });

const variantStyles = (theme: Theme, variant: Variant, glow: boolean): CSSObject => {
  const paint = bubbleColors(theme, variant, glow);
  const halo = `${rems(theme, 0, 0, TOOLTIP_GLOW.blur, TOOLTIP_GLOW.spread)} ${paint.glow}`;
  return {
    backgroundColor: paint.ground,
    color: paint.ink,
    ...(paint.edge && { border: `1px solid ${paint.edge}` }),
    ...(variant === "light" && { boxShadow: theme.shadows[4] }),
    ...(variant === "glass" && { backdropFilter: `blur(${rem(theme, 20)})` }),
    ...(paint.glow && { boxShadow: halo }),
  };
};

/**
 * The bubble's own look, applied to the BUBBLE (FUT-3093).
 *
 * It used to sit on a `styled(MuiTooltip)` root as `& .MuiTooltip-tooltip`, but
 * MUI renders the bubble in a portal, outside that root — so none of it ever
 * reached the screen, and every tooltip wore MUI's see-through grey instead of
 * the variant it asked for. `slotProps.tooltip.sx` lands on the bubble itself.
 * No `overflow: hidden`: now that it applies, it would clip an `arrow`.
 */
const bubbleSx =
  (
    variant: Variant,
    size: string,
    glow: boolean,
    pulse: boolean,
    maxWidth: number | undefined,
  ) =>
  (theme: Theme): CSSObject => {
    const sized = sizeStyles(size);
    return {
      borderRadius: theme.spacing(1),
      fontSize: sized.fontSize(theme),
      padding: sized.padding(theme),
      fontWeight: TOOLTIP_WEIGHT,
      transition: "all 0.3s ease",
      position: "relative",
      maxWidth: tooltipCap(maxWidth)(theme),
      ...variantStyles(theme, variant, glow),
      ...(pulse && { animation: `${pulseAnimation} 2s infinite` }),
    };
  };

/**
 * The tooltip's cap: `TOOLTIP_MAX_WIDTH` design px unless the caller says otherwise. `sx` has
 * always read a number of 1 or less as a fraction of the parent, and that stays so.
 */
const tooltipCap =
  (maxWidth: number | undefined) =>
  (theme: Theme): string => {
    const cap = maxWidth ?? TOOLTIP_MAX_WIDTH;
    return cap <= 1 && cap !== 0 ? `${cap * 100}%` : rem(theme, cap);
  };

export const Tooltip = React.forwardRef<HTMLDivElement, TooltipProps>(
  (
    {
      variant = "default",
      size = "md",
      glow = false,
      pulse = false,
      maxWidth,
      dataTestId,
      children,
      title,
      ...props
    },
    ref,
  ) => {
    const { ground } = bubbleColors(useTheme(), variant, glow);
    const childWithTestId = dataTestId
      ? React.cloneElement(
          children as React.ReactElement<{ "data-testid"?: string }>,
          {
            "data-testid": `${dataTestId}-trigger`,
          },
        )
      : children;

    return (
      <MuiTooltip
        ref={ref}
        title={bubbleWords(title, ground, variant === "glass" ? TOOLTIP_GLASS_PAPER : undefined)}
        enterDelay={0}
        leaveDelay={0}
        disableHoverListener={false}
        disableFocusListener={false}
        disableTouchListener={false}
        slotProps={{
          tooltip: {
            sx: bubbleSx(variant, size, glow, pulse, maxWidth),
            role: "tooltip",
            ...(dataTestId && { "data-testid": `${dataTestId}-content` }),
          },
          arrow: {
            sx: { color: ground },
          },
        }}
        {...props}
      >
        {childWithTestId}
      </MuiTooltip>
    );
  },
);

Tooltip.displayName = "Tooltip";
