'use client';

import {
  Box,
  Stack,
  Step,
  StepConnector,
  stepConnectorClasses,
  StepLabel,
  Stepper,
  styled,
  type StepIconProps,
  Typography,
} from '@mui/material';
import { Fragment, type ReactNode } from 'react';

import type { ProviderSetupGuide as Guide, SetupSection } from '@12-apps/payments-backend';

import { PANEL_SX, T } from './panel-tokens';

import { richText } from './rich-text';
import { StepRow, type StepActions } from './setup-step-row';

/**
 * Renders a provider's step-by-step onboarding walkthrough — the reusable
 * equivalent of the PagBank "Como gerar o token e cadastrar as URLs"
 * screen: an onboarding stepper (Conectar conta → Homologar → Ativar
 * vendas) plus numbered instruction sections with dashboard links and
 * copy-paste URL fields. Content comes from the backend adapter's
 * `setupGuide`; this component owns only presentation.
 */
export interface ProviderSetupGuideProps {
  guide: Guide;
  /** Index into `guide.stages` of the merchant's current stage. */
  activeStage?: number;
  /**
   * Handlers for the in-app actions an adapter's steps can request, keyed by
   * the adapter's opaque action id (PagBank asks for `homologacao-anexo`).
   * An action with no handler renders NO button — the step's text still reads
   * correctly on its own, so a host can adopt a provider before implementing
   * its optional conveniences.
   */
  actions?: Record<string, { label: string; run: () => void | Promise<void> }>;
  /**
   * Rendered between the stepper and the current section — where the steps
   * ALREADY finished go, as one-line rows.
   *
   * Above the open card rather than below it, because that is the reading
   * order the stepper promises: done, doing, still to do. Below, a completed
   * step looked like a consequence of the one in progress.
   */
  beforeSections?: ReactNode;
  /**
   * Rendered INSIDE the current section's card, after its steps.
   *
   * This is where the walkthrough stops being prose and becomes the thing
   * itself: the instruction "informe sua InfiniteTag" and the field you type it
   * into are one step, and separating them put a card of advice above a
   * detached input, leaving the owner to work out that the two were related.
   */
  sectionFooter?: ReactNode;
}

/**
 * The numbered dot: 24px, filled once the store is ON or PAST the step.
 *
 * MUI's own icon is a 24px circle with the number inside and the same fill for
 * active and completed, which is nearly the prototype — the differences are the
 * exact greys and the ✓ on a finished step, and on a screen whose whole job is
 * "where am I" those are the two things that carry the answer.
 */
function StageIcon({ active, completed, icon }: StepIconProps) {
  const filled = active || completed;
  return (
    <Box
      sx={{
        width: 24,
        height: 24,
        borderRadius: '50%',
        background: filled ? T.brand : '#d9dbe1',
        color: '#fff',
        fontSize: '12px',
        fontWeight: 700,
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {completed ? '✓' : icon}
    </Box>
  );
}

/** A 2px rule that turns brand-coloured behind the steps already passed. */
const StageConnector = styled(StepConnector)({
  top: 11,
  [`& .${stepConnectorClasses.line}`]: { borderTopWidth: 2, borderColor: T.line },
  [`&.${stepConnectorClasses.active} .${stepConnectorClasses.line}`]: { borderColor: T.brandLine },
  [`&.${stepConnectorClasses.completed} .${stepConnectorClasses.line}`]: {
    borderColor: T.brandLine,
  },
});

const STAGE_LABEL_SX = {
  '& .MuiStepLabel-label': {
    fontSize: '12px',
    color: T.ink3,
    lineHeight: 1.25,
    mt: '7px !important',
    '&.Mui-active': { color: T.ink, fontWeight: 650 },
    '&.Mui-completed': { color: T.ink3, fontWeight: 400 },
  },
} as const;

/** The stage dots across the top of a walkthrough. */
function GuideStepper({ guide, activeStage }: { guide: Guide; activeStage: number }) {
  return (
    <Stepper
      activeStep={activeStage}
      alternativeLabel
      connector={<StageConnector />}
      sx={{ px: '20px', pt: '6px', pb: '18px' }}
    >
      {guide.stages.map((stage, index) => (
        <Step key={stage.id} completed={index < activeStage}>
          <StepLabel slots={{ stepIcon: StageIcon }} sx={STAGE_LABEL_SX}>
            {stage.label}
          </StepLabel>
        </Step>
      ))}
    </Stepper>
  );
}

export function ProviderSetupGuide({
  guide,
  activeStage = 0,
  actions,
  beforeSections,
  sectionFooter,
}: ProviderSetupGuideProps) {
  return (
    <Stack spacing={0} data-testid="payments-setup-guide">
      <GuideStepper guide={guide} activeStage={activeStage} />
      {beforeSections}
      {guide.sections.map((section) => (
        <SectionCard key={section.id} section={section} actions={actions} footer={sectionFooter} />
      ))}
    </Stack>
  );
}

/**
 * One open step around a live control, or — with no walkthrough — the control
 * on its own, in the SAME React tree either way (FUT-6180).
 *
 * The credential form used to sit in a bare box until the walkthrough
 * answered and inside the step card after, which are two different trees: the
 * answer mounted a NEW `<input>`, so whatever the owner was typing went into
 * the one being removed and "Salvar" stayed disabled. Here the walkthrough is
 * chrome drawn AROUND the footer — the stepper, the card's header and its
 * steps switch on and off as siblings, and every element between this stack
 * and the footer keeps its type, its place and its key — so a late answer, a
 * refetch or a failed one changes the frame and never the field. Kept apart
 * from `ProviderSetupGuide`, whose sections are keyed and remount on purpose.
 */
export function GuideFrame({
  guide,
  activeStage = 0,
  actions,
  beforeSections,
  section,
  footer,
}: {
  guide: Guide | null;
  activeStage?: number;
  actions?: StepActions;
  beforeSections?: ReactNode;
  /** The open step, or null: no walkthrough, or none left to show. */
  section: SetupSection | null;
  footer?: ReactNode;
}) {
  return (
    <Stack spacing={0} data-testid={guide ? 'payments-setup-guide' : undefined}>
      {guide ? <GuideStepper guide={guide} activeStage={activeStage} /> : null}
      {beforeSections}
      <SectionCard section={section} actions={actions} footer={footer} />
    </Stack>
  );
}

/** A step card's title and intro; nothing at all with no section (`SectionCard`). */
function SectionHead({ section }: { section: SetupSection | null }) {
  if (!section) return null;
  return (
    <Box sx={{ px: '18px', pt: '15px' }}>
      <Typography
        // Where focus lands when a retried read brings this step back.
        data-step-title=""
        tabIndex={-1}
        sx={{ fontSize: '14.5px', fontWeight: 700, color: T.ink, outline: 'none' }}
      >
        {section.title}
      </Typography>
      {section.intro ? (
        <Typography sx={{ fontSize: '12.5px', color: T.ink3, mt: '5px', lineHeight: 1.5 }}>
          {richText(section.intro)}
        </Typography>
      ) : null}
    </Box>
  );
}

/**
 * A step's card. With no section it draws no chrome at all — the same
 * elements, unstyled — so the footer is in the same place in both
 * (`GuideFrame`). What belongs to one section is keyed by its id, so a step's
 * own state (a revealed copy field, a "copied ✓") does not leak into the next.
 */
function SectionCard({
  section,
  actions,
  footer,
}: {
  section: SetupSection | null;
  actions: StepActions;
  footer?: ReactNode;
}) {
  // The step whose completion only the OWNER can report is not a row among the
  // instructions — it is what this panel is FOR. It moves to the action bar, so
  // the control the owner is working toward is the last thing in the block and
  // stays on screen while they read the steps above it.
  const steps = section?.steps ?? [];
  const asks = steps.filter((step) => step.action !== undefined);
  const reads = steps.filter((step) => step.action === undefined);
  const id = section?.id ?? '';

  return (
    <Box
      sx={section ? PANEL_SX : undefined}
      // Which section is showing is now a FACT about the store's progress, not
      // a constant, so it needs to be assertable by id rather than by matching
      // the prose inside it.
      data-testid={section ? `payments-setup-section-${section.id}` : undefined}
    >
      <Fragment key={`head-${id}`}>
        <SectionHead section={section} />
      </Fragment>
      <Box sx={section ? { px: '18px', pt: '14px', pb: '18px' } : undefined}>
        <Stack spacing={section ? 1.5 : 0}>
          <Fragment key={`reads-${id}`}>
            {reads.map((step, index) => (
              <StepRow key={index} step={step} actions={actions} />
            ))}
          </Fragment>
          {footer}
        </Stack>
      </Box>
      <Fragment key={`asks-${id}`}>
        {asks.map((step, index) => (
          <StepRow key={`ask-${index}`} step={step} actions={actions} />
        ))}
      </Fragment>
    </Box>
  );
}
