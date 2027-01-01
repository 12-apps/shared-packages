"use client";

import type { JSX } from "react";

import { Alert } from "@12-apps/ui/data-display/Alert";
import { Box } from "@12-apps/ui/layout/Box";
import { BoxButton } from "@12-apps/ui/layout/BoxButton";
import { BoxLink } from "@12-apps/ui/layout/BoxLink";
import { useBreakpointDown } from "@12-apps/ui/provider";
import { InlineText } from "@12-apps/ui/typography/InlineText";
import { Text } from "@12-apps/ui/typography/Text";

import type { CompleteDiscountsWebCopy } from "./copy";

/**
 * "Datas indisponíveis" (FUT-4482, review round 4): a rule written in the
 * store's zone that the server cannot place now, because that zone is not one
 * it knows. Said once above the list, above the form's boxes, and — where the
 * list's Vigência cell is off-screen — under the row's name.
 */

/**
 * Where the host's own time-zone setting is (review round 4): a route, or a
 * handler for a host that opens it some other way. Optional — without it the
 * notice names the cause and offers no link. One or the other, never both —
 * which would win is a guess (review round 5). The label is the packs'
 * `window.openTimeZone`, never the host's: copy ships bilingual.
 */
export type DiscountsTimeZoneSettings =
  | { href: string; onClick?: never }
  | { onClick: () => void; href?: never };

function SettingsLink({
  settings,
  label,
}: {
  settings: DiscountsTimeZoneSettings;
  label: string;
}): JSX.Element {
  if (settings.href !== undefined) {
    return (
      <BoxLink href={settings.href} underline="soft" color="inherit" alignSelf="start" dataTestId="discounts-open-time-zone">
        <InlineText weight="semibold">{label}</InlineText>
      </BoxLink>
    );
  }
  return (
    <BoxButton
      type="button"
      appearance="link"
      alignSelf="start"
      onClick={settings.onClick}
      dataTestId="discounts-open-time-zone"
    >
      {label}
    </BoxButton>
  );
}

/**
 * The notice itself: warning (amber), never danger — nothing failed that the
 * operator did.
 */
export function DaysUnknownNotice({
  copy,
  message,
  timeZoneSettings,
  dataTestId,
}: {
  copy: CompleteDiscountsWebCopy;
  message: string;
  timeZoneSettings?: DiscountsTimeZoneSettings | undefined;
  dataTestId: string;
}): JSX.Element {
  return (
    <Alert
      variant="warning"
      animate={false}
      description={message}
      // One line sits centred beside its icon, and a wrapped message keeps
      // the icon on its first line.
      dense
      dataTestId={dataTestId}
    >
      {timeZoneSettings ? <SettingsLink settings={timeZoneSettings} label={copy.window.openTimeZone} /> : null}
    </Alert>
  );
}

/** What a row tells the list notice: days it cannot show, or days it cannot change. */
type LockedRow = { record: { daysUnknown?: boolean | undefined; datesLocked?: boolean | undefined } };

/**
 * The list notice's words, or null for none. Days unknown on any row say so
 * (and that every row is locked); otherwise a row whose days show but cannot
 * change — a legacy row under an unknown zone (review round 9) — says that.
 */
function listNoticeMessage(rows: readonly LockedRow[], copy: CompleteDiscountsWebCopy): string | null {
  if (rows.some((row) => row.record.daysUnknown === true)) return copy.window.daysUnknownList;
  return rows.some((row) => row.record.datesLocked === true) ? copy.window.datesLockedList : null;
}

/** One notice above the list whenever any row's days are unknown or locked; nothing otherwise. */
export function DaysUnknownListNotice({
  rows,
  copy,
  timeZoneSettings,
}: {
  rows: readonly LockedRow[];
  copy: CompleteDiscountsWebCopy;
  timeZoneSettings?: DiscountsTimeZoneSettings | undefined;
}): JSX.Element | null {
  const message = listNoticeMessage(rows, copy);
  if (message === null) return null;
  return (
    <Box mb={2}>
      <DaysUnknownNotice
        copy={copy}
        message={message}
        timeZoneSettings={timeZoneSettings}
        dataTestId="discounts-days-unknown-notice"
      />
    </Box>
  );
}

/**
 * The short words under a row's name, for the widths where the table's
 * Vigência cell has scrolled off to the right: below `lg` the nine columns
 * do not fit beside the admin's rails (measured: off-screen at 900, on screen
 * at 1280), so the grid scrolls sideways. From `lg` the cell itself says them.
 */
export function DaysUnknownMarker({ copy, paused = false }: { copy: CompleteDiscountsWebCopy; paused?: boolean }): JSX.Element {
  const words = copy.window;
  const narrow = useBreakpointDown("lg");
  return (
    <Box component="span" flow="block" hidden={!narrow} dataTestId="discount-days-unknown-marker">
      {/* The status column is off-screen too below lg: a rule that is not
          active says so here, or the phone reads it as running (round 6). */}
      {/* As typed: this marker's colour stays the theme's own warning.dark. */}
      <Text color="warning" ink="darkAsTyped" size={12} weight="semibold" lineHeight={1.66} tracking={0.03333} align="start">
        {paused ? words.daysUnknownPaused : words.daysUnknown}
      </Text>
    </Box>
  );
}

/** The Nome cell: the name, and the marker when the row's days are unknown. */
export function nameCell(
  row: { name: string; record: { daysUnknown?: boolean | undefined; active?: boolean | undefined } },
  copy: CompleteDiscountsWebCopy,
): JSX.Element {
  return (
    <>
      <InlineText>{row.name}</InlineText>
      {row.record.daysUnknown === true ? <DaysUnknownMarker copy={copy} paused={row.record.active === false} /> : null}
    </>
  );
}
