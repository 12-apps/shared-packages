import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React, { useState } from 'react';

import { NavigationMegaSection } from './NavigationMegaSection';
import { NavigationStandardBody } from './NavigationStandardBody';
import {
  LogoBar,
  NavigationShell } from './NavigationMenu.shell';
import { MEGA_COLUMN_MIN, resolveNavigationProps } from './NavigationMenu.metrics';
import type { NavigationMenuItem,NavigationMenuProps } from './NavigationMenu.types';
import { rem } from '../../../tokens/relative';






// The mega-menu layout is a different shape from the list-based variants: a
// grid of titled sections rather than a single column.
// onItemClick and dataTestId are not on NavigationMenuProps; they arrive through
// the rest props and are forwarded to the item renderer, so they are named here.
type MegaMenuLayoutProps = NavigationMenuProps & {
  collapsed: boolean;
  onItemClick?: (item: NavigationMenuItem) => void;
  dataTestId?: string;
};

const MegaMenuLayout = React.forwardRef<HTMLDivElement, MegaMenuLayoutProps>(
  (
    {
      variant,
      logo,
      items,
      size,
      minimal,
      dataTestId: _dataTestId,
      className,
      maxWidth,
      style,
      ...props
    },
    ref,
  ) => {
    const theme = useTheme();
    // An inline style reads a number as px: a number here is design px.
    const cap = typeof maxWidth === 'number' ? rem(theme, maxWidth) : maxWidth;
    return (
    <NavigationShell
      ref={ref}
      variant={variant}
      minimal={minimal}
      className={className}
      style={{ maxWidth: cap, ...style }}
      {...props}
    >
      <Paper
        elevation={minimal ? 0 : 1}
        sx={{
          width: '100%',
          overflow: 'hidden',
          background: minimal ? 'transparent' : undefined }}
      >
        {logo && <LogoBar>{logo}</LogoBar>}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fit, minmax(${rem(theme, MEGA_COLUMN_MIN)}, 1fr))`,
            gap: 3,
            p: 3 }}
        >
          {items.map((section, sectionIndex) => (
            <NavigationMegaSection
              key={section.id}
              section={section}
              sectionIndex={sectionIndex}
              variant={variant}
              size={size}
              minimal={minimal}
            />
          ))}
        </Box>
      </Paper>
    </NavigationShell>
  );
  },
);

MegaMenuLayout.displayName = 'MegaMenuLayout';

export const NavigationMenu = React.forwardRef<HTMLDivElement, NavigationMenuProps>(
  (componentProps, ref) => {
    const {
      variant,
      items,
      size,
      minimal,
      collapsible,
      collapsed: controlledCollapsed,
      onCollapseChange,
      collapseLabel,
      expandLabel,
      logo,
      endContent,
      maxWidth,
      showDividers,
      className,
      style,
      ...props
    } = resolveNavigationProps(componentProps);

    const [internalCollapsed, setInternalCollapsed] = useState(false);

    // Controlled when the caller passes `collapsed`, uncontrolled otherwise.
    const isControlled = controlledCollapsed !== undefined;
    const collapsed = isControlled ? controlledCollapsed : internalCollapsed;

    const handleCollapseToggle = () => {
      if (!isControlled) setInternalCollapsed(!collapsed);
      onCollapseChange?.(!collapsed);
    };

    if (variant === 'mega') {
      return (
        <MegaMenuLayout
          ref={ref}
          variant={variant}
          collapsed={collapsed}
          logo={logo}
          items={items}
          size={size}
          minimal={minimal}
          className={className}
          maxWidth={maxWidth}
          style={style}
          {...props}
        />
      );
    }

    return (
      <NavigationShell
        ref={ref}
        variant={variant}
        minimal={minimal}
        collapsed={collapsed}
        className={className}
        style={style}
        {...props}
      >
        <NavigationStandardBody
          variant={variant}
          size={size}
          minimal={minimal}
          collapsed={collapsed}
          collapsible={collapsible}
          showDividers={showDividers}
          items={items}
          logo={logo}
          endContent={endContent}
          collapseLabel={collapseLabel}
          expandLabel={expandLabel}
          onCollapseToggle={handleCollapseToggle}
        />
      </NavigationShell>
    );
  },
);

NavigationMenu.displayName = 'NavigationMenu';
