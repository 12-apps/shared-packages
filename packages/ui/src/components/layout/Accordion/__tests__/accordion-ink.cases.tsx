import type * as React from 'react';

import type { Draws } from '../../../../test-utils/__tests__/contrast-grid';
import type { AccordionActionsBaseProps, AccordionBaseProps, AccordionDetailsBaseProps, AccordionSummaryBaseProps } from '../Accordion.base';

interface Parts {
  Accordion: React.ComponentType<AccordionBaseProps>;
  AccordionSummary: React.ComponentType<AccordionSummaryBaseProps>;
  AccordionDetails: React.ComponentType<AccordionDetailsBaseProps>;
  AccordionActions: React.ComponentType<AccordionActionsBaseProps>;
}

const VARIANTS = ['default', 'glass', 'bordered', 'separated'] as const;

/** A panel open and one closed, in each variant. */
export const accordionDraws = ({ Accordion, AccordionSummary, AccordionDetails, AccordionActions }: Parts): Draws => {
  const draw = (props: Partial<AccordionBaseProps>): React.ReactElement => (
    <Accordion {...props}>
      <AccordionSummary>Header</AccordionSummary>
      <AccordionDetails>Body</AccordionDetails>
      <AccordionActions>Foot</AccordionActions>
    </Accordion>
  );
  return {
    ...Object.fromEntries(VARIANTS.flatMap((variant) => [true, false].map((open) => [`${variant}, ${open ? 'open' : 'closed'}`, draw({ variant, defaultExpanded: open })]))),
    'off default': draw({ disabled: true, defaultExpanded: true }),
  };
};
