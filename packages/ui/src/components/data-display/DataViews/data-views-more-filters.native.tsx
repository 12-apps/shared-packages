/**
 * "MAIS" — the filter overflow on the native renderer (the web's is
 * `data-views-more-filters.tsx`): its trigger, its popover and its footer.
 * What goes INSIDE it is `data-views-more-fields.native.tsx`.
 *
 * An applied filter is ranked ahead of an idle one for the bar's slots but is
 * not exempt from shedding, so on a phone most applied filters live in here.
 * The trigger therefore takes the brand tone and counts the APPLIED ones when
 * there are any: a filter you cannot see is a filter you forget you set.
 */
import * as React from "react";
import { useWindowDimensions, View } from "react-native";

import { useDataViewsCopy } from "./data-views-copy-context";
import { fieldClearing, type MoreFieldProps } from "./data-views-more-fields.core";
import { MORE_SPACING, MoreGroup, MoreQuick } from "./data-views-more-fields.native";
import type { OverflowField } from "./data-views-overflow.base";
import { useStillAnchor } from "./data-views-still-anchor.native";
import { Icon } from "../../../icons/Icon.native";
import FilterAltRounded from "../../../icons/glyphs/FilterAltRounded";
import KeyboardArrowDownRounded from "../../../icons/glyphs/KeyboardArrowDownRounded";
import type { InlineLevel } from "../../../platform/inline-level";
import { useBreakpointDown } from "../../../provider/use-breakpoint.native";
import { Button } from "../../form/Button/index.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";
import { Popover } from "../Popover/index.native";
import { POPOVER_BORDER, POPOVER_EDGE_GAP } from "../Popover/Popover.metrics";

/** The panel's width from `sm` up: a day range's 280px month inside 12px of padding (the web's 320). */
const PANEL_WIDTH = 320;
/**
 * The room the native `Popover` leaves its paper: the window less its edge gap
 * each side. The web narrows MUI's `marginThreshold` to 8px on a phone; the
 * native popover has no such knob and caps its paper at this room, so a panel
 * wider than it is cut at the paper's edge (measured at 320: the "Até" box and
 * the group's "Limpar" were clipped by 16px).
 */
const roomFor = (screen: number): number => screen - 2 * POPOVER_EDGE_GAP;
/**
 * How much of the window's height the panel leaves: the paper's edge gap and
 * its border, each side. The native paper wraps what it holds in a scroller of
 * its own, so a panel as tall as its fields scrolled there whole, its "Limpar
 * filtros" footer with it. Held to the paper's room, the panel never makes the
 * paper scroll: its fields' scroller shrinks into it and the footer stays put
 * under it, as the web's column pins it (R1 UI F12).
 */
const PANEL_HEIGHT_INSET = 2 * (POPOVER_EDGE_GAP + POPOVER_BORDER.width);

/** The trigger's count: filled in the primary ink once a field in here is applied. */
function MoreBadge({ value, applied, testIdPrefix }: { value: number; applied: boolean; testIdPrefix: string }): React.JSX.Element {
  return (
    <Box
      px={0.75}
      radius="full"
      bg={applied ? "primary" : "selected"}
      bgStep={applied ? "solid" : undefined}
      dataTestId={`${testIdPrefix}-more-badge`}
    >
      <Text
        size={11}
        weight={applied ? "bold" : undefined}
        color={applied ? "primary" : "neutral"}
        ink={applied ? "onSolid" : undefined}
        tabularNums
      >
        {value}
      </Text>
    </Box>
  );
}

/** The trigger, badged with how many fields had no room, or how many of them are applied. */
function MoreTrigger({
  count,
  appliedCount,
  compact,
  onOpen,
  open,
  testIdPrefix,
}: {
  count: number;
  appliedCount: number;
  /** Icon only: the same rung that strips Exibir/Exportar. */
  compact: boolean;
  onOpen: () => void;
  open: boolean;
  testIdPrefix: string;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  const applied = appliedCount > 0;
  return (
    <Button
      variant="outline"
      size="sm"
      color="neutral"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-expanded={open}
      dataTestId={`${testIdPrefix}-more-filters`}
      aria-label={applied ? copy.filters.moreFiltersApplied(count, appliedCount) : copy.filters.moreFilters(count)}
    >
      <Box direction="row" align="center" gap={0.5}>
        <Icon glyph={FilterAltRounded} size="sm" color={applied ? "primary" : "inherit"} ink={applied ? "onWash" : undefined} />
        {compact ? null : (
          // Applied, the label is the brand's wash ink: solved on the bar's grounds and the pressed wash (FUT-9056).
          <Text size={13} weight="semibold" color={applied ? "primary" : "neutral"} ink={applied ? "onWash" : undefined}>
            {copy.filters.moreTriggerLabel}
          </Text>
        )}
        <MoreBadge value={applied ? appliedCount : count} applied={applied} testIdPrefix={testIdPrefix} />
        {compact ? null : <Icon glyph={KeyboardArrowDownRounded} size="sm" color="inherit" />}
      </Box>
    </Button>
  );
}

/** The panel's heading: what these are, and why they are in here. */
function MoreHeading(): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box direction="row" align="center" gap={1} px={1.5} py={1} bordered="bottom" borderColor="divider">
      <Text size={12} color="neutral" fade tracking={0.5}>
        {copy.filters.moreHeading.toLocaleUpperCase("pt-BR")}
      </Text>
      <Box ml="auto" shrink={1}>
        <Text size={12} color="neutral" fade>
          {copy.filters.overflowNote}
        </Text>
      </Box>
    </Box>
  );
}

/**
 * The panel's own way back to the unfiltered list. `reserved` holds its row
 * with nothing in it, so a panel holding a day range does not grow by a row
 * at the first tap on its calendar and move its top under the finger.
 */
function MoreFooter({
  onClearAll,
  testIdPrefix,
  reserved,
}: {
  onClearAll: () => void;
  testIdPrefix: string;
  reserved: boolean;
}): React.JSX.Element {
  const copy = useDataViewsCopy();
  return (
    <Box
      px={1.5}
      py={0.5}
      bordered="top"
      borderColor={reserved ? "transparent" : "divider"}
      opacity={reserved ? 0 : 1}
      inert={reserved}
      dataTestId={`${testIdPrefix}-more-footer`}
    >
      <Box direction="row">
        <Button
          variant="text"
          size="sm"
          color="primary"
          disabled={reserved}
          onClick={reserved ? undefined : onClearAll}
          dataTestId={reserved ? undefined : `${testIdPrefix}-more-clear-all`}
        >
          {copy.filters.clearAll}
        </Button>
      </Box>
    </Box>
  );
}

/** Props of {@link MoreFilters}: the web's. */
export interface MoreFiltersProps<T extends Record<string, unknown>> extends MoreFieldProps {
  fields: OverflowField<T>[];
  /** Changes on every clear-all; the fields here are keyed on it, so a half-typed bound goes too. */
  clearKey?: number;
  /** Icon only: the same rung that strips Exibir/Exportar. */
  compact?: boolean;
  /** Clears every filter, not just the ones in here. */
  onClearAll: () => void;
  /** Whether anything is applied anywhere: the footer is pointless otherwise. */
  anyApplied: boolean;
  /** So the bar can freeze its split while this is open: a field applied in here stays in here. */
  onOpenChange?: (open: boolean) => void;
}

/** The overflow trigger and panel. Renders nothing when everything fits. */
export function MoreFilters<T extends Record<string, unknown>>({
  fields,
  onOpenChange,
  onClearAll,
  anyApplied,
  compact = false,
  clearKey,
  ...rest
}: MoreFiltersProps<T>): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  const still = useStillAnchor();
  const anchorRef = React.useRef<View>(null);
  const phone = useBreakpointDown("sm");
  const { width: screen } = useWindowDimensions();
  if (fields.length === 0) return null;
  const holdsDayRange = fields.some((field) => field.range?.kind === "day");
  const appliedCount = fields.filter((field) => fieldClearing({ field, ...rest }).applied).length;
  const width = phone ? roomFor(screen) : Math.min(PANEL_WIDTH, roomFor(screen));
  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <MoreTrigger
          count={fields.length}
          appliedCount={appliedCount}
          compact={compact}
          open={still.anchor != null}
          onOpen={() => {
            if (!anchorRef.current) return;
            still.open(anchorRef.current);
            onOpenChange?.(true);
          }}
          testIdPrefix={rest.testIdPrefix}
        />
      </View>
      <Popover
        {...still.popoverProps}
        onClose={() => {
          still.close();
          onOpenChange?.(false);
        }}
        maxWidth={width}
        aria-label={copy.filters.moreHeading}
        dataTestId={`${rest.testIdPrefix}-more-popover`}
      >
        <Box
          width={width}
          shrink={1}
          maxHeight={{ viewportMinus: PANEL_HEIGHT_INSET }}
          dataTestId={`${rest.testIdPrefix}-more-panel`}
        >
          <MoreHeading />
          <Box scroll shrink={1} px={phone ? 1 : 1.5} pb={phone ? 1 : 1.5} pt={MORE_SPACING.aboveFirst}>
            <React.Fragment key={clearKey}>
              {fields.map((field, index) =>
                field.quick ? (
                  <MoreQuick key={field.id} quick={field.quick} last={index === fields.length - 1} {...rest} />
                ) : (
                  <MoreGroup key={field.id} field={field} last={index === fields.length - 1} {...rest} />
                ),
              )}
            </React.Fragment>
          </Box>
          {anyApplied || holdsDayRange ? (
            <MoreFooter onClearAll={onClearAll} testIdPrefix={rest.testIdPrefix} reserved={!anyApplied} />
          ) : null}
        </Box>
      </Popover>
    </>
  );
}
(MoreFilters as InlineLevel).inlineLevel = true;
