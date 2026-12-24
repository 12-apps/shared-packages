import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import MuiAccordion from '@mui/material/Accordion/index.js';
import MuiAccordionActions from '@mui/material/AccordionActions/index.js';
import MuiAccordionDetails from '@mui/material/AccordionDetails/index.js';
import MuiAccordionSummary from '@mui/material/AccordionSummary/index.js';
import { alpha, useTheme, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { ReplaceTheme, themeOnFill } from '../../../provider/PageTheme';
import { surfaceAround } from '../../../tokens/page-around';
import { rem } from '../../../tokens/relative';

import {
  ACCORDION_ACTIONS,
  ACCORDION_DETAILS,
  ACCORDION_HAIRLINE,
  ACCORDION_HOVER_ALPHA,
  ACCORDION_RULE_ALPHA,
  ACCORDION_SUMMARY,
  ACCORDION_TRANSITION,
} from './Accordion.metrics';
import { accordionVariantStyles, glassFills } from './Accordion.styles';
import type { 
  AccordionActionsProps, 
  AccordionDetailsProps, 
  AccordionProps, 
  AccordionSummaryProps} from './Accordion.types';

const ICON_TRANSITION = `transform ${ACCORDION_TRANSITION.ms / 1000}s cubic-bezier(${ACCORDION_TRANSITION.bezier.join(', ')})`;

/** The theme on `fills`, see-through papers over the filled surface around; null on the page, and for a part with a solid paper. */
function useSeeThroughTheme(fills: ((theme: Theme) => string[]) | null): Theme | null {
  const theme = useTheme();
  return React.useMemo(() => (fills && surfaceAround(theme) ? themeOnFill(theme, { fills: fills(theme) }) : null), [fills, theme]);
}

/** Each child under `theme`, one by one: MUI reads the first as the header. */
const eachUnder = (theme: Theme | null, children: React.ReactNode): React.ReactNode =>
  theme ? React.Children.map(children, (child) => <ReplaceTheme theme={theme}>{child}</ReplaceTheme>) : children;

const actionsFill = (theme: Theme): string => alpha(theme.palette.background.paper, ACCORDION_ACTIONS.backgroundAlpha);
const actionsFills = (theme: Theme): string[] => [actionsFill(theme)];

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
  const glass = useSeeThroughTheme(variant === 'glass' ? glassFills : null);

  return (
    <MuiAccordion
      disabled={disabled}
      defaultExpanded={defaultExpanded}
      expanded={expanded}
      onChange={onChange}
      data-testid={testId}
      sx={{
        ...accordionVariantStyles(theme, variant),
        ...(glass && { color: glass.palette.text.primary }),
        ...sx,
      }}
      {...props}
    >
      {eachUnder(glass, children) as typeof children}
    </MuiAccordion>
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
          color: theme.palette.text.secondary,
        },
        '& .MuiAccordionSummary-expandIconWrapper.Mui-expanded': {
          transform: `rotate(${ACCORDION_SUMMARY.iconTurnDeg}deg)`,
          color: theme.palette.primary.main,
        },
        '&:hover': {
          backgroundColor: alpha(theme.palette.action.hover, ACCORDION_HOVER_ALPHA),
          '& .MuiAccordionSummary-expandIconWrapper': {
            color: theme.palette.primary.main,
          },
        },
        '&.Mui-focusVisible': {
          outline: `${rem(theme, ACCORDION_SUMMARY.focusRing.width)} solid ${theme.palette.primary.main}`,
          outlineOffset: rem(theme, ACCORDION_SUMMARY.focusRing.width),
        },
        // Enhanced keyboard navigation styles
        '&:focus-visible': {
          outline: `${rem(theme, ACCORDION_SUMMARY.focusRing.width)} solid ${theme.palette.primary.main}`,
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
        borderTop: `${ACCORDION_HAIRLINE}px solid ${alpha(theme.palette.divider, ACCORDION_RULE_ALPHA)}`,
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
  const inside = useSeeThroughTheme(actionsFills);

  return (
    <MuiAccordionActions 
      disableSpacing={disableSpacing}
      data-testid={testId}
      sx={{
        padding: theme.spacing(ACCORDION_ACTIONS.paddingYUnits, ACCORDION_ACTIONS.paddingXUnits),
        borderTop: `${ACCORDION_HAIRLINE}px solid ${alpha(theme.palette.divider, ACCORDION_RULE_ALPHA)}`,
        backgroundColor: actionsFill(theme),
        backdropFilter: `blur(${rem(theme, ACCORDION_ACTIONS.blurPx)})`,
        ...(inside && { color: inside.palette.text.primary }),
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
      {eachUnder(inside, children)}
    </MuiAccordionActions>
  );
};