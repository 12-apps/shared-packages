import ArrowForwardIos from '@mui/icons-material/ArrowForwardIos';
import ChevronRight from '@mui/icons-material/ChevronRight';
import NavigateNext from '@mui/icons-material/NavigateNext';
import Box from '@mui/material/Box/index.js';
import MuiBreadcrumbs from '@mui/material/Breadcrumbs/index.js';
import { useTheme, styled } from '@mui/material/styles/index.js';
import useMediaQuery from '@mui/material/useMediaQuery/index.js';
import React from 'react';

import {
  barEdge,
  barGround,
  breadcrumbsBarStyles,
  sizeIconMap } from './Breadcrumbs.styles';
import { BreadcrumbEntry } from './BreadcrumbEntry';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { collapseItems } from './Breadcrumbs.collapse';
import { resolveBreadcrumbsProps } from './Breadcrumbs.defaults';
import { DEFAULT_SEPARATOR_PX, SEPARATOR_ALPHA } from './Breadcrumbs.metrics';
import type { BreadcrumbsProps } from './Breadcrumbs.types';
import { OnPageTheme } from '../../../provider/PageTheme';
import { sxRem } from '../../../tokens/relative';

// Animation keyframes
const StyledBreadcrumbs = styled(MuiBreadcrumbs, {
  shouldForwardProp: (prop) =>
    prop !== 'size' && prop !== 'color' && prop !== 'visualStyle' && prop !== 'elevation' && prop !== 'edge' })<{ size?: string; color?: string; visualStyle?: string; elevation?: number; edge?: string }>(
  ({ theme, size, color, visualStyle, elevation = 0, edge }) => ({
    ...breadcrumbsBarStyles({ theme, size, color, visualStyle, elevation, edge }) }),
);

const AnimatedSeparator = styled(Box)(() => ({
  display: 'flex',
  alignItems: 'center',
  opacity: SEPARATOR_ALPHA,
  transition: 'all 0.2s ease',

  '&:hover': {
    opacity: 1,
    transform: 'scale(1.1)' } }));

const getSeparator = (separatorType: string) => {
  const separatorContent = (() => {
    switch (separatorType) {
      case 'slash':
        return '/';
      case 'arrow':
        return <NavigateNext fontSize="small" />;
      case 'chevron':
        return <ChevronRight fontSize="small" />;
      case 'dot':
        return '•';
      case 'pipe':
        return '|';
      default:
        return <ArrowForwardIos sx={{ fontSize: sxRem(DEFAULT_SEPARATOR_PX) }} />;
    }
  })();

  return <AnimatedSeparator>{separatorContent}</AnimatedSeparator>;
};

export const Breadcrumbs = React.forwardRef<HTMLElement, BreadcrumbsProps>(
  (componentProps, ref) => {
    const {
      variant,
      separatorType,
      items,
      separator,
      maxItems,
      showHomeIcon,
      size,
      color,
      elevation,
      collapseBehavior,
      mobileMaxItems,
      ariaLabel,
      copy,
      dataTestId,
      ...props
    } = resolveBreadcrumbsProps(componentProps);
    const theme = useTheme();
    // separatorType picks a built-in separator; an explicit `separator` wins.
    // This was computed before but never passed on, so separatorType had no
    // effect on what rendered.
    const finalSeparator = separator || getSeparator(separatorType);
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const iconSize = sizeIconMap[size];

    // Handle mobile collapsing
    const effectiveMaxItems = isMobile ? mobileMaxItems : maxItems;
    const shouldCollapse = items.length > effectiveMaxItems;

    const { displayItems, collapsedItems } = collapseItems({
      items,
      effectiveMaxItems,
      collapseBehavior });

    return (
      <OnPageTheme paper={variant === 'elevated'} fill={barGround(theme, variant)}>
        <StyledBreadcrumbs
          ref={ref}
          separator={finalSeparator}
          // What is drawn is collapsed already: MUI, left to its own limit, would do it again.
          maxItems={shouldCollapse ? displayItems.length : effectiveMaxItems}
          size={size}
          color={color}
          visualStyle={variant}
          elevation={elevation}
          edge={barEdge(theme, variant)}
          aria-label={ariaLabel || EN_US_UI_LABELS.breadcrumbs.navigation}
          role="navigation"
          data-testid={dataTestId || 'breadcrumbs'}
          {...props}
        >
          {displayItems.map((item, index) => (
            <BreadcrumbEntry
              copy={copy}
              key={index}
              item={item}
              index={index}
              itemCount={displayItems.length}
              collapsedItems={collapsedItems}
              collapseBehavior={collapseBehavior}
              separator={finalSeparator}
              showHomeIcon={showHomeIcon}
              iconSize={iconSize}
              size={size}
              variant={variant}
              dataTestId={dataTestId}
            />
          ))}
        </StyledBreadcrumbs>
      </OnPageTheme>
    );
  },
);

Breadcrumbs.displayName = 'Breadcrumbs';
