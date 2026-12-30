import type { JSX } from "react";

import { Box } from "@12-apps/ui/layout/Box";
import { BoxLink } from "@12-apps/ui/layout/BoxLink";
import { List } from "@12-apps/ui/layout/List";
import { InlineText } from "@12-apps/ui/typography/InlineText";
import { Text } from "@12-apps/ui/typography/Text";

import { LIVE_REGION } from "../live-region";
import { Paragraph } from "../paragraph";
import { followLink, useLinkOwnLine } from "./device";

/** What the account-deletion screens are drawn from: the facts, the notices and the refusal. */

/** One fact per row, with a hairline under every row but the last (the prototype's). */
export function Facts({ items, mark }: { items: readonly string[]; mark: "×" | "✓" }): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <List>
      {items.map((item, index) => (
        <List.Item key={item} py={1} bordered={index === items.length - 1 ? undefined : "bottom"}>
          <Box direction="row" gap={1}>
            <Text color="secondary" aria-hidden>{mark}</Text>
            <Box minWidth={0} shrink={1}>
              <Text>{item}</Text>
            </Box>
          </Box>
        </List.Item>
      ))}
    </List>
  );
}

interface NoticeRow {
  readonly lead: string;
  readonly text: string;
  readonly href: string;
  readonly action: string;
}

interface NoticeProps {
  readonly title: string;
  readonly rows: readonly NoticeRow[];
  readonly testId: string;
  /** The host's own `navigate`, when it passed one. */
  readonly navigate: ((url: string) => void) | undefined;
}

/**
 * The action inside a notice: inline from `sm` up, and never broken across two
 * lines there: a wrapped link's box spans both and covers the row's start.
 * Below `sm`, its own line at least 40px tall, so the tap target never overlaps
 * the next row; there it wraps, so long words stay inside the card.
 */
function NoticeLink({ row, navigate }: { row: NoticeRow; navigate: NoticeProps["navigate"] }): JSX.Element {
  const press = followLink(row.href, navigate);
  const ownLine = useLinkOwnLine();
  const words = <Text weight="semibold" underline noWrap={!ownLine}>{row.action}</Text>;
  if (!ownLine) return <BoxLink href={row.href} underline="none" {...press}>{words}</BoxLink>;
  return (
    <Box direction="column" align="start">
      <BoxLink href={row.href} underline="none" direction="row" align="center" minHeight="px(40)" {...press}>
        <Box minWidth={0} shrink={1}>{words}</Box>
      </BoxLink>
    </Box>
  );
}

/** The flat, lightly tinted box of the prototype: static, so `status`, not `alert`. */
export function Notice({ title, rows, testId, navigate }: NoticeProps): JSX.Element | null {
  if (rows.length === 0) return null;
  return (
    <Box role="status" {...LIVE_REGION} dataTestId={testId} tint={{ color: "warning", alpha: 0.1 }} radius="1x" px={2} py={1.5}>
      <Paragraph weight="semibold">{title}</Paragraph>
      <List bullets gap={0.5}>
        {rows.map((row, index) => (
          <List.Item key={`${row.href}-${index}`}>
            <Text>
              {row.lead ? <InlineText weight="bold">{row.lead}</InlineText> : null}
              {row.lead ? " " : null}
              {row.text}{" "}
            </Text>
            {row.action ? <NoticeLink row={row} navigate={navigate} /> : null}
          </List.Item>
        ))}
      </List>
    </Box>
  );
}

/** One error style on both screens: announced as it appears. */
export function ErrorLine({ message, id }: { message: string | null; id?: string }): JSX.Element | null {
  if (!message) return null;
  return <Paragraph size="sm" color="danger" role="alert" id={id} dataTestId={id ?? "deletion-error"}>{message}</Paragraph>;
}
