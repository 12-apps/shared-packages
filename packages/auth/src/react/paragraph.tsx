import type { ComponentProps, JSX } from "react";

import { Box } from "@12-apps/ui/layout/Box";
import { Text } from "@12-apps/ui/typography/Text";

import { LIVE_ALERT } from "./live-region";

interface ParagraphProps extends Pick<ComponentProps<typeof Text>, "size" | "color" | "weight" | "children"> {
  id?: string;
  role?: "alert" | "status";
  dataTestId?: string;
}

/**
 * A `Text` on a line of its own, a `p` in a browser. A column, so the line is as tall as its own text asks.
 * Not `@12-apps/ui`'s `Paragraph`, whose sizes and margins are a long text's.
 */
export function Paragraph({ id, role, dataTestId, ...text }: ParagraphProps): JSX.Element {
  return (
    <Box component="p" m={0} direction="column" id={id} role={role} {...(role === "alert" ? LIVE_ALERT : {})} dataTestId={dataTestId}>
      <Text {...text} />
    </Box>
  );
}
