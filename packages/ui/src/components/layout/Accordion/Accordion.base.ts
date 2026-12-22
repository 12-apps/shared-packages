import type { ReactElement, ReactNode } from 'react';

/**
 * WHAT AN `Accordion` IS, WHICHEVER RENDERER DRAWS IT.
 *
 * No MUI and no react-native: `Accordion.types.ts` adds what the web takes on
 * top, `Accordion.types.native.ts` what a device does. `onChange` is not here
 * because its event is the renderer's own.
 */
export type AccordionVariant = 'default' | 'glass' | 'bordered' | 'separated';

export interface AccordionBaseProps {
  /** The first child is the summary; every other one is shown while expanded. */
  children: ReactElement | ReactElement[];
  variant?: AccordionVariant;
  disabled?: boolean;
  /** Expanded on the first render, for an accordion that keeps its own state. */
  defaultExpanded?: boolean;
  /** Controlled: the caller answers `onChange`. */
  expanded?: boolean;
  /** The open header keeps the closed one's height, with no margin around the open panel. */
  disableGutters?: boolean;
  'data-testid'?: string;
}

export interface AccordionSummaryBaseProps {
  children: ReactNode;
  /** `null` draws no icon. */
  expandIcon?: ReactNode;
  disabled?: boolean;
  'data-testid'?: string;
}

export interface AccordionDetailsBaseProps {
  children: ReactNode;
  'data-testid'?: string;
}

export interface AccordionActionsBaseProps {
  children: ReactNode;
  disableSpacing?: boolean;
  'data-testid'?: string;
}
