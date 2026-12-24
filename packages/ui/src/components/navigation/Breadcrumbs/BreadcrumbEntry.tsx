import Home from '@mui/icons-material/Home';
import MoreHoriz from '@mui/icons-material/MoreHoriz';
import Box from '@mui/material/Box/index.js';
import Fade from '@mui/material/Fade/index.js';
import Link from '@mui/material/Link/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import type { DisplayItem } from './Breadcrumbs.collapse';
import { makeTestId } from './Breadcrumbs.defaults';
import { ACTIVE_CRUMB, crumbFontSize, CRUMB_BOX, CRUMB_GLASS } from './Breadcrumbs.metrics';
import { breadcrumbLinkStyles, glassGround } from './Breadcrumbs.styles';
import type { BreadcrumbItem } from './Breadcrumbs.types';
import type { BreadcrumbCopy } from '../../../copy';
import { OnPageTheme } from '../../../provider/PageTheme';
import { tintOf } from '../../../tokens/declared-role';
import { rem, sxRem } from '../../../tokens/relative';

const BreadcrumbLink = styled(Link, {
  shouldForwardProp: (prop) => prop !== 'size' && prop !== 'active' && prop !== 'visualStyle' })<{ size?: string; active?: boolean; visualStyle?: string }>(
  ({ theme, size, active, visualStyle }) => ({
    ...breadcrumbLinkStyles({ theme, size, active, visualStyle }) }),
);

const BreadcrumbText = styled(Typography, {
  shouldForwardProp: (prop) => prop !== 'size' && prop !== 'visualStyle' })<{ size?: string; visualStyle?: string }>(({ theme, size, visualStyle }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(CRUMB_BOX.gap),
  fontSize: rem(theme, crumbFontSize(size, false)),
  fontWeight: ACTIVE_CRUMB.weight,
  color: theme.palette.primary.main,
  padding: theme.spacing(CRUMB_BOX.wide.y, CRUMB_BOX.wide.x),
  borderRadius: theme.spacing(CRUMB_BOX.radius),
  position: 'relative',

  ...(visualStyle === 'glass' && {
    background: `linear-gradient(135deg, ${alpha(tintOf(theme.palette.primary), CRUMB_GLASS.from)} 0%, ${alpha(tintOf(theme.palette.primary), CRUMB_GLASS.to)} 100%)`,
    backdropFilter: `blur(${rem(theme, 4)})`,
    border: `1px solid ${alpha(theme.palette.primary.main, CRUMB_GLASS.border)}` }),

  '& .breadcrumb-icon': {
    color: theme.palette.primary.main },

  // Mobile responsiveness
  [theme.breakpoints.down('sm')]: {
    fontSize: rem(theme, crumbFontSize(size, true)),
    padding: theme.spacing(CRUMB_BOX.narrow.y, CRUMB_BOX.narrow.x) } }));

/** How solid the list the "..." opens is. */
const COLLAPSED_LIST_ALPHA = 0.95;

// The list that drops down from the "..." trigger.
const CollapsedItemsPopover: React.FC<{
  open: boolean;
  items: BreadcrumbItem[];
  size: string;
  visualStyle?: string;
  dataTestId?: string;
  onSelect: () => void;
}> = ({ open, items, dataTestId, onSelect }) => {
  const ground = glassGround(useTheme(), COLLAPSED_LIST_ALPHA);
  return (
  <Fade in={open}>
    <Box
      sx={{
        background: ground,
        backdropFilter: (theme) => `blur(${rem(theme, 10)})`,
        borderRadius: 1,
        boxShadow: 3,
        p: 1,
        minWidth: sxRem(150) }}
    >
      <OnPageTheme paper={false} fill={ground}>
        {items.map((item, index) => (
          <Box
            key={index}
            component="a"
            href={item.href || '#'}
            onClick={(e) => {
              onSelect();
              item.onClick?.(e);
            }}
            sx={{
              display: 'block',
              px: 2,
              py: 1,
              color: 'text.secondary',
              textDecoration: 'none',
              borderRadius: 0.5,
              transition: 'all 0.2s',
              '&:hover': {
                backgroundColor: 'action.hover',
                color: 'primary.main' } }}
            data-testid={dataTestId ? `${dataTestId}-collapsed-item-${index}` : `breadcrumbs-collapsed-item-${index}`}
          >
            {item.label}
          </Box>
        ))}
      </OnPageTheme>
    </Box>
  </Fade>
  );
};

const CollapsedMenu = ({
  items,
  size,
  visualStyle,
  copy,
  dataTestId }: {
  items: BreadcrumbItem[];
  size: string;
  visualStyle?: string;
  copy: BreadcrumbCopy;
  dataTestId?: string;
}) => {
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  return (
    <>
      <Tooltip title={copy.showMore} arrow>
        <BreadcrumbLink
          onClick={handleClick}
          size={size}
          visualStyle={visualStyle}
          sx={{ cursor: 'pointer' }}
          data-testid={dataTestId ? `${dataTestId}-collapsed-menu` : 'breadcrumbs-collapsed-menu'}
        >
          <MoreHoriz className="breadcrumb-icon" />
        </BreadcrumbLink>
      </Tooltip>
      <Box
        sx={{
          position: 'absolute',
          top: '100%',
          left: 0,
          mt: 1,
          display: open ? 'block' : 'none',
          zIndex: 1000 }}
        data-testid={dataTestId ? `${dataTestId}-collapsed-menu-items` : 'breadcrumbs-collapsed-menu-items'}
      >
        <CollapsedItemsPopover
          open={open}
          items={items}
          size={size}
          visualStyle={visualStyle}
          dataTestId={dataTestId}
          onSelect={handleClose}
        />
      </Box>
    </>
  );
};

// The leading crumb gets a house unless it brings its own icon; everything else
// shows only what it supplies.
const crumbIcon = ({
  item,
  isFirst,
  showHomeIcon,
  iconSize }: {
  item: BreadcrumbItem;
  isFirst: boolean;
  showHomeIcon: boolean;
  iconSize: 'small' | 'medium';
}) => {
  if (isFirst && showHomeIcon && !item.icon) {
    return <Home className="breadcrumb-icon" fontSize={iconSize} />;
  }

  if (!item.icon) return null;

  return (
    <Box component="span" className="breadcrumb-icon" sx={{ display: 'flex', alignItems: 'center' }}>
      {item.icon}
    </Box>
  );
};

const EllipsisCrumb: React.FC<{ label: string; copy: BreadcrumbCopy; dataTestId?: string }> = ({
  label,
  copy,
  dataTestId }) => (
  <Tooltip title={copy.moreItems} arrow>
            <Box
              sx={{
                px: 1,
                color: 'text.disabled',
                cursor: 'default',
                userSelect: 'none' }}
              data-testid={dataTestId ? `${dataTestId}-ellipsis` : 'breadcrumbs-ellipsis'}
            >
              {label}
            </Box>
          </Tooltip>
);

const ClickableCrumb: React.FC<{
  item: BreadcrumbItem;
  index: number;
  icon: React.ReactNode;
  size: string;
  variant: string;
  isActive: boolean;
  testId: (suffix: string, own?: string) => string;
}> = ({ item, index, icon, size, variant, isActive, testId }) => (
  <Tooltip title={item.tooltip || item.label} arrow disableHoverListener={!item.tooltip}>
    <BreadcrumbLink
      href={item.href || '#'}
      onClick={item.onClick}
      size={size}
      visualStyle={variant}
      active={isActive}
      underline="none"
      aria-label={item.ariaLabel || item.label}
      data-testid={testId(`link-${index}`, item.dataTestId)}
    >
      {icon}
      <span>{item.label}</span>
    </BreadcrumbLink>
  </Tooltip>
);

// One crumb: the collapsed-menu stand-in, the ellipsis, the active tail item or
// a plain link.
export const BreadcrumbEntry: React.FC<{
  item: DisplayItem<BreadcrumbItem>;
  index: number;
  itemCount: number;
  collapsedItems: BreadcrumbItem[];
  collapseBehavior: string;
  separator: React.ReactNode;
  showHomeIcon: boolean;
  iconSize: 'small' | 'medium';
  size: string;
  variant: string;
  copy: BreadcrumbCopy;
  dataTestId?: string;
}> = ({
  item,
  index,
  itemCount,
  collapsedItems,
  collapseBehavior,
  separator,
  showHomeIcon,
  iconSize,
  size,
  variant,
  copy,
  dataTestId }) => {
  const testId = makeTestId(dataTestId);
  const isLast = index === itemCount - 1;
  // The tail crumb is the current page unless it is the ellipsis placeholder.
  const isActive = item.active || (isLast && !item.isEllipsis);

  const isCollapsePoint =
    index === 1 && collapsedItems.length > 0 && collapseBehavior === 'menu';

  if (isCollapsePoint) {
    return (
      <>
        <CollapsedMenu
          copy={copy}
          items={collapsedItems}
          size={size}
          visualStyle={variant}
          dataTestId={dataTestId}
        />
        {separator}
      </>
    );
  }

  if (item.isEllipsis) {
    return <EllipsisCrumb copy={copy} label={item.label} dataTestId={dataTestId} />;
  }

  const icon = crumbIcon({ item, isFirst: index === 0, showHomeIcon, iconSize });

  if (isActive) {
    return (
      <BreadcrumbText
        size={size}
        visualStyle={variant}
        aria-current="page"
        data-testid={testId(`item-${index}`, item.dataTestId)}
      >
        {icon}
        <span>{item.label}</span>
      </BreadcrumbText>
    );
  }

  return (
    <ClickableCrumb
      item={item}
      index={index}
      icon={icon}
      size={size}
      variant={variant}
      isActive={isActive}
      testId={testId}
    />
  );
};
