import Box from '@mui/material/Box/index.js';
import Stack from '@mui/material/Stack/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { panelPart, type PanelAction, type PanelSubmit } from './Panel.base';
import { PANEL_METRICS } from './Panel.metrics';
import type { PanelProps } from './Panel.types';
import { rem } from '../../../tokens/relative';
import { onPage } from '../../../platform/on-page';
import { surfaces } from '../../../tokens/surfaces';
import { Button } from '../../form/Button/Button';
import { ownPaper } from '../../../tokens/own-paper';

/** A container query on the panel's own width: the frame answers its width, never the screen's. */
const narrowQuery = (theme: Theme, below: number): string => `@container (width < ${rem(theme, below)})`;

const frameSx = (maxWidth: number): SxProps<Theme> => (theme: Theme) => ({
  containerType: 'inline-size',
  width: '100%',
  maxWidth: rem(theme, maxWidth),
  maxHeight: '100%',
  display: 'flex',
  flexDirection: 'column',
  ...ownPaper(theme, surfaces(theme).raised),
  border: 1,
  borderColor: 'divider',
  borderRadius: 3,
  overflow: 'hidden',
});

const footerSx = (narrowBelow: number): SxProps<Theme> => (theme: Theme) => ({
  flexShrink: 0,
  borderTop: 1,
  borderColor: 'divider',
  bgcolor: theme.palette.background.default,
  px: 3,
  py: 2,
  gap: 1.5,
  // The frame's 48px buttons.
  '& .MuiButton-root': { minHeight: rem(theme, 48), px: 2.5 },
  [narrowQuery(theme, narrowBelow)]: { flexDirection: 'column-reverse', '& .MuiButton-root': { width: '100%' } },
});

const hintSx = (narrowBelow: number): SxProps<Theme> => (theme: Theme) => ({
  [narrowQuery(theme, narrowBelow)]: { display: 'none' },
});

interface FooterProps {
  actions: readonly PanelAction[];
  submit?: PanelSubmit;
  isForm: boolean;
  narrowBelow: number;
  dataTestId?: string;
}

/** The footer band: the other actions, then the submit; stacked full width, submit on top, when narrow. */
function PanelFooter({ actions, submit, isForm, narrowBelow, dataTestId }: FooterProps) {
  return (
    <Stack direction="row" justifyContent="flex-end" data-testid={panelPart(dataTestId, 'footer')} sx={footerSx(narrowBelow)}>
      {actions.map((action, index) => (
        <Button
          key={index}
          type="button"
          variant={action.variant ?? 'outline'}
          color={action.color ?? 'neutral'}
          disabled={action.disabled}
          onClick={action.onClick}
          dataTestId={action.dataTestId ?? panelPart(dataTestId, `action-${index}`)}
        >
          {action.label}
        </Button>
      ))}
      {submit ? (
        <Button
          type={isForm ? 'submit' : 'button'}
          variant="solid"
          color="primary"
          disabled={submit.disabled || !isForm}
          loading={submit.loading}
          dataTestId={submit.dataTestId ?? panelPart(dataTestId, 'submit')}
        >
          {submit.label}
        </Button>
      ) : null}
    </Stack>
  );
}

/** With `onSubmit` the frame is a `form`: Enter in a field runs the submit. */
function formProps(onSubmit: (() => void) | undefined) {
  if (onSubmit === undefined) return {};
  return {
    component: 'form' as const,
    noValidate: true,
    onSubmit: (event: React.FormEvent) => {
      event.preventDefault();
      onSubmit();
    },
  };
}

/**
 * A framed card that never outgrows its container: the header, a body that
 * scrolls inside, an optional fixed band and a footer of 48px actions that
 * stays on screen. With `onSubmit` it is a `form`, so Enter in a field runs
 * the submit. Below `narrowBelow` px of its own width it drops the hint and
 * stacks the footer full width, the submit on top.
 */
export const Panel = React.forwardRef<HTMLElement, PanelProps>(function Panel(
  { title, hint, children, aside, actions = [], submit, onSubmit, maxWidth = PANEL_METRICS.maxWidth, narrowBelow = PANEL_METRICS.narrowBelow, dataTestId },
  ref,
) {
  const titleId = React.useId();
  return onPage(
    <Box ref={ref} component="section" {...formProps(onSubmit)} aria-labelledby={titleId} data-testid={dataTestId} sx={frameSx(maxWidth)}>
      <Stack spacing={0.75} sx={{ px: 3, pt: 3, pb: 1, flexShrink: 0 }}>
        <Box id={titleId}>{title}</Box>
        {hint ? (
          <Box data-testid={panelPart(dataTestId, 'hint')} sx={hintSx(narrowBelow)}>
            {hint}
          </Box>
        ) : null}
      </Stack>
      {/* `pt` is half the gap under the header: a field's raised label draws above the field, and the scrolling box cuts there. */}
      <Box data-testid={panelPart(dataTestId, 'body')} sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', px: 3, pt: 1, pb: 2 }}>
        {children}
      </Box>
      {aside ? (
        <Box data-testid={panelPart(dataTestId, 'aside')} sx={{ px: 3, pb: 2, flexShrink: 0 }}>
          {aside}
        </Box>
      ) : null}
      {actions.length > 0 || submit ? (
        <PanelFooter actions={actions} submit={submit} isForm={onSubmit !== undefined} narrowBelow={narrowBelow} dataTestId={dataTestId} />
      ) : null}
    </Box>,
  );
});

Panel.displayName = 'Panel';
