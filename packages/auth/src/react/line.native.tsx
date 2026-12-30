import type { JSX } from "react";

import { Text } from "@12-apps/ui/typography/Text";

import type { LineProps } from "./line.base";

/** A device has no elements: a title is read out as a heading, a paragraph is a text. */
export function Line({ as, ...text }: LineProps): JSX.Element {
  const title = as === "h1" ? { role: "heading" as const, "aria-level": 1 } : {};
  return <Text {...text} {...title} />;
}
