import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import MuiAccordion from '@mui/material/Accordion/index.js';
import MuiAccordionActions from '@mui/material/AccordionActions/index.js';
import MuiAccordionDetails from '@mui/material/AccordionDetails/index.js';
import MuiAccordionSummary from '@mui/material/AccordionSummary/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { OnPage } from '../../../platform/on-page';
import { rem } from '../../../tokens/relative';
import { withWord } from '../../navigation/quiet-and-lit';

import {
  ACCORDION_ACTIONS,
  ACCORDION_DETAILS,
  ACCORDION_HAIRLINE,
  ACCORDION_SUMMARY,
  ACCORDION_TRANSITION,
  accordionPaint,
  ACTIONS_PAPER,
} from './Accordion.metrics';
import { actionsPaint, headerPaint, panelInk, ruleInk } from './Accordion.paint';
import { accordionVariantStyles } from './Accordion.styles';
import type { 
  AccordionActionsProps, 
  AccordionDetailsProps, 
  AccordionProps, 
  AccordionSummaryProps} from './Accordion.types';

const ICON_TRANSITION = `transform ${ACCORDION_TRANSITION.ms / 1000}s cubic-bezier(${ACCORDION_TRANSITION.bezier.join(', ')})`;

export const Accordion: React.FC<AccordionProps> = ({
  children,
  variant = 'default',
  disabled = false,
  defaultExpanded = false,
  expanded,
  onChange,
  sx,
  'data-testid': testId = 'accordion',
  ...props
}) => {
  const theme = useTheme();
  // MUI keeps an uncontrolled panel's state; this follows it, for the paint.
  const [own, setOwn] = React.useState(defaultExpanded);
  const open = expanded ?? own;

  return (
    <OnPage {...accordionPaint(variant, disabled, open, theme.palette.action.disabledBackground)}>
      <MuiAccordion
        disabled={disabled}
        defaultExpanded={defaultExpanded}
        expanded={expanded}
        onChange={(event, next) => {
          setOwn(next);
          onChange?.(event, next);
        }}
        data-testid={testId}
        sx={{
          color: panelInk(theme, variant, disabled, open),
          ...accordionVariantStyles(theme, variant, disabled),
          ...sx,
        }}
        {...props}
      >
        {children}
      </MuiAccordion>
    </OnPage>
  );
};

export const AccordionSummary: React.FC<AccordionSummaryProps> = ({
  children,
  expandIcon = <ExpandMoreIcon />,
  disabled = false,
  'data-testid': testId = 'accordion-summary',
  ...props
}) => {
  const theme = useTheme();
  const { primary, text } = theme.palette;
  const { hover, focus, icon, marked } = headerPaint(theme);
  const grey = (held: string): string => withWord(theme, text.secondary, held);
  const lit = (held: string): string => withWord(theme, primary.main, held);

  // Clone expandIcon to add data-testid if it's a valid React element
  const iconWithTestId = React.isValidElement(expandIcon)
    ? React.cloneElement(expandIcon as React.ReactElement<{ 'data-testid'?: string }>, {
        'data-testid': 'accordion-icon',
      })
    : expandIcon;

  return (
    <MuiAccordionSummary
      expandIcon={iconWithTestId}
      disabled={disabled}
      data-testid={testId}
      sx={{
        minHeight: rem(theme, ACCORDION_SUMMARY.minHeight),
        '& .MuiAccordionSummary-expandIconWrapper': {
          transition: ICON_TRANSITION,
          color: grey(icon),
        },
        '& .MuiAccordionSummary-expandIconWrapper.Mui-expanded': {
          transform: `rotate(${ACCORDION_SUMMARY.iconTurnDeg}deg)`,
          color: lit(marked),
        },
        '&:hover': {
          backgroundColor: hover.ground,
          '& .MuiAccordionSummary-expandIconWrapper': {
            color: lit(hover.marked),
          },
        },
        // MUI states no ink in these two: `:where()` weighs nothing, so a colour a screen writes for a header stays on in both.
        '&:where(:hover)': { color: hover.ink },
        '&:where(.Mui-focusVisible)': { color: focus.ink },
        '&:where(.Mui-focusVisible) .MuiAccordionSummary-expandIconWrapper': {
          color: grey(focus.icon),
        },
        // A pointer marks the icon under the focus too, as an open panel does.
        '&:where(.Mui-focusVisible):hover .MuiAccordionSummary-expandIconWrapper, &:where(.Mui-focusVisible) .MuiAccordionSummary-expandIconWrapper.Mui-expanded': {
          color: lit(focus.marked),
        },
        '&.Mui-focusVisible': {
          backgroundColor: focus.ground,
          outline: `${rem(theme, ACCORDION_SUMMARY.focusRing.width)} solid ${focus.ring}`,
          outlineOffset: rem(theme, ACCORDION_SUMMARY.focusRing.width),
        },
        // Enhanced keyboard navigation styles
        '&:focus-visible': {
          outline: `${rem(theme, ACCORDION_SUMMARY.focusRing.width)} solid ${focus.ring}`,
          outlineOffset: rem(theme, ACCORDION_SUMMARY.focusRing.offset),
        },
      }}
      {...props}
    >
      {children}
    </MuiAccordionSummary>
  );
};

export const AccordionDetails: React.FC<AccordionDetailsProps> = ({
  children,
  'data-testid': testId = 'accordion-details',
  ...props
}) => {
  const theme = useTheme();

  return (
    <MuiAccordionDetails 
      data-testid={testId}
      sx={{
        paddingTop: theme.spacing(ACCORDION_DETAILS.paddingTopUnits),
        paddingBottom: theme.spacing(ACCORDION_DETAILS.paddingBottomUnits),
        borderTop: `${ACCORDION_HAIRLINE}px solid ${ruleInk(theme)}`,
        // Smooth content reveal animation
        '& > *': {
          animation: `fadeInUp ${ACCORDION_DETAILS.reveal.ms / 1000}s ease-out`,
        },
        '@keyframes fadeInUp': {
          '0%': {
            opacity: 0,
            transform: `translateY(${rem(theme, ACCORDION_DETAILS.reveal.risePx)})`,
          },
          '100%': {
            opacity: 1,
            transform: 'translateY(0)',
          },
        },
      }}
      {...props}
    >
      {children}
    </MuiAccordionDetails>
  );
};

export const AccordionActions: React.FC<AccordionActionsProps> = ({
  children,
  disableSpacing = false,
  'data-testid': testId = 'accordion-actions',
  ...props
}) => {
  const theme = useTheme();
  const { ground, ink } = actionsPaint(theme);

  return (
    <OnPage letsThrough veil paper={ACTIONS_PAPER}>
      <MuiAccordionActions
        disableSpacing={disableSpacing}
        data-testid={testId}
        sx={{
          padding: theme.spacing(ACCORDION_ACTIONS.paddingYUnits, ACCORDION_ACTIONS.paddingXUnits),
          borderTop: `${ACCORDION_HAIRLINE}px solid ${ruleInk(theme)}`,
          backgroundColor: ground,
          ...(ink && { color: ink }),
          backdropFilter: `blur(${rem(theme, ACCORDION_ACTIONS.blurPx)})`,
          // Animate button entries
          '& > *': {
            transition: 'all 0.2s ease-in-out',
            '&:hover': {
              transform: `translateY(${rem(theme, -ACCORDION_ACTIONS.liftPx)})`,
            },
          },
        }}
        {...props}
      >
        {children}
      </MuiAccordionActions>
    </OnPage>
  );
};