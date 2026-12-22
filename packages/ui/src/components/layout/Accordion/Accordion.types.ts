import type { AccordionProps as MuiAccordionProps } from '@mui/material/Accordion/index.js';

import type {
  AccordionActionsBaseProps,
  AccordionBaseProps,
  AccordionDetailsBaseProps,
  AccordionSummaryBaseProps,
} from './Accordion.base';

export type { AccordionVariant } from './Accordion.base';

/** The web `Accordion`: the shared contract, plus everything MUI's own takes. */
export interface AccordionProps
  extends AccordionBaseProps,
    Omit<MuiAccordionProps, 'variant' | 'onChange' | keyof AccordionBaseProps> {
  onChange?: (event: React.SyntheticEvent, expanded: boolean) => void;
}

export type AccordionSummaryProps = AccordionSummaryBaseProps;

export type AccordionDetailsProps = AccordionDetailsBaseProps;

export type AccordionActionsProps = AccordionActionsBaseProps;
