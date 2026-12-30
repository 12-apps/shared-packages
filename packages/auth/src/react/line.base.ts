import type { ComponentProps } from "react";

import type { Text } from "@12-apps/ui/typography/Text";

type TextProps = ComponentProps<typeof Text>;

/** A `Text` that is a paragraph or a page's title. */
export interface LineProps
  extends Pick<TextProps, "variant" | "size" | "color" | "weight" | "id" | "dataTestId" | "children"> {
  /** What the text is: the web draws the element, a device reads out the title as a heading. */
  as: "p" | "h1";
  role?: "alert" | "status";
}
