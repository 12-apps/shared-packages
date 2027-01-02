import { drawsWhatItCannotRead } from './unreadable-theme.cases';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { nativeShell } from '../../../test-utils/__tests__/contrast-shell.native';
import { Stepper } from '../../data-display/Stepper/Stepper.native';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../../layout/Accordion/Accordion.native';
import { WorkflowStep } from '../../utility/WorkflowStep/WorkflowStep.native';
import { Breadcrumbs } from '../Breadcrumbs/Breadcrumbs.native';
import { Pagination } from '../Pagination/Pagination.native';
import { Tabs } from '../Tabs/Tabs.native';

drawsWhatItCannotRead(nativeShell, useUiTheme, { Tabs, Pagination, Breadcrumbs, Stepper, WorkflowStep, accordion: { Accordion, AccordionSummary, AccordionDetails, AccordionActions } });
