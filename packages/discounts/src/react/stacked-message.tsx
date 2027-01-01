"use client";

import type { JSX } from "react";

import { FormMessage } from "@12-apps/ui/form/Form";
import { Box } from "@12-apps/ui/layout/Box";

/**
 * A refusal drawn as one line of a `Stack` with a `gap`. `FormMessage` brings
 * 4px of its own above its words, for a field that leaves it no room; the gap
 * is the whole room here, so those 4px are taken back.
 */
export function StackedMessage({ dataTestId, children }: { dataTestId: string; children: string }): JSX.Element {
  return (
    <Box mt={-0.5}>
      <FormMessage error dataTestId={dataTestId}>
        {children}
      </FormMessage>
    </Box>
  );
}
