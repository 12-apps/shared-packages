import type { JSX } from "react";

import { Text } from "@12-apps/ui/typography/Text";

import type { LineProps } from "./line.base";

/** A text drawn as the element it is; `line.native.tsx` is the device's half. */
export function Line({ as, ...text }: LineProps): JSX.Element {
  const element = { as };
  return <Text {...text} {...element} />;
}
