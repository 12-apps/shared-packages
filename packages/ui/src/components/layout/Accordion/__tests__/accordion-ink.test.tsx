/** The web `Accordion` reads at the number its theme declares on every surface that paints itself (FUT-8234). */
import { accordionDraws } from './accordion-ink.cases';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../Accordion';

readsEverywhere(webShell, accordionDraws({ Accordion, AccordionActions, AccordionDetails, AccordionSummary }));
