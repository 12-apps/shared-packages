import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import AppBar from '@mui/material/AppBar/index.js';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Divider from '@mui/material/Divider/index.js';
import ListItemIcon from '@mui/material/ListItemIcon/index.js';
import ListItemText from '@mui/material/ListItemText/index.js';
import Menu from '@mui/material/Menu/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React, { useState } from 'react';

import { OnPageTheme } from '../../../provider/PageTheme';
import { withDefaults } from '../../../utils/withDefaults';

import { useMenubarMenus } from './Menubar.hooks';
import { barGround, barStyles, innerBarStyles } from './Menubar.styles';
import { MenubarToolbar } from './Menubar.toolbar';

import type {
  MenubarGroupProps,
  MenubarItem,
  MenubarProps,
} from './Menubar.types';

const DEFAULTS = {
  variant: 'default',
  size: 'md',
  color: 'neutral',
  orientation: 'horizontal',
  glow: false,
  pulse: false,
  glass: false,
  gradient: false,
  loading: false,
  disabled: false,
  sticky: false,
  transparent: false,
  blur: false,
  elevation: 4,
  fullWidth: true,
} satisfies Partial<MenubarProps>;

type ResolvedProps = MenubarProps & Required<Pick<MenubarProps, keyof typeof DEFAULTS>>;

export const Menubar: React.FC<MenubarProps> = (props) => {
  const {
    ariaLabel, items, variant, size, color, orientation, glow, pulse, glass, gradient,
    loading, disabled, className, style, logo, endContent, sticky, transparent,
    blur, elevation, fullWidth, onClick, onFocus, onBlur,
    'data-testid': dataTestId,
  } = withDefaults(props, DEFAULTS) as ResolvedProps;

  const theme = useTheme();
  const { activeMenu, menuRefs, handleMenuOpen, handleMenuClose, handleItemClick } =
    useMenubarMenus(onClick);

  const isVertical = orientation === 'vertical';

  const flags = { variant, size, color, glow, pulse, glass, gradient, blur, transparent, elevation };
  const barSx = barStyles(theme, flags);

  const content = (
    // MUI's AppBar gives its Paper a root of its own, so the bar hands down what it paints itself.
    <OnPageTheme {...barGround(theme, flags)}>
      <MenubarToolbar
        ariaLabel={ariaLabel}
        barSx={isVertical ? barSx : innerBarStyles(barSx, variant)}
        items={items}
        size={size}
        orientation={orientation}
        disabled={disabled}
        loading={loading}
        logo={logo}
        endContent={endContent}
        fullWidth={fullWidth}
        activeMenu={activeMenu}
        menuRefs={menuRefs}
        onOpen={handleMenuOpen}
        onActivate={handleItemClick}
        onClose={handleMenuClose}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    </OnPageTheme>
  );

  // A vertical bar is not an app bar: AppBar's fixed/sticky positioning assumes
  // a horizontal strip at the top of the page.
  if (isVertical) {
    return (
      <Box
        className={className}
        sx={{
          ...style,
          position: sticky ? 'sticky' : 'relative',
          top: sticky ? 0 : 'auto',
          zIndex: theme.zIndex.appBar,
        }}
      >
        {content}
      </Box>
    );
  }

  return (
    <AppBar
      position={sticky ? 'sticky' : 'static'}
      className={className}
      data-testid={dataTestId}
      sx={{ ...barSx, ...style }}
      elevation={0}
      component="header"
    >
      {content}
    </AppBar>
  );
};


export const MenubarGroup: React.FC<MenubarGroupProps> = ({
  label,
  items,
  icon,
  disabled,
  open,
  onOpenChange,
  onClick,
  className,
  style,
}) => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const isOpen = open !== undefined ? open : Boolean(anchorEl);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
    onOpenChange?.(true);
  };

  const handleClose = () => {
    setAnchorEl(null);
    onOpenChange?.(false);
  };

  const handleItemClick = (item: MenubarItem) => {
    if (item.action) {
      item.action();
    }
    onClick?.(item);
    handleClose();
  };

  return (
    <>
      <Button
        onClick={handleClick}
        disabled={disabled}
        data-page-ink=""
        startIcon={icon}
        endIcon={<KeyboardArrowDownIcon />}
        className={className}
        sx={style}
      >
        {label}
      </Button>
      <Menu anchorEl={anchorEl} open={isOpen} onClose={handleClose}>
        {items.map((item) =>
          item.divider ? (
            <Divider key={item.id} />
          ) : (
            <MenuItem key={item.id} onClick={() => handleItemClick(item)} disabled={item.disabled}>
              {item.icon && <ListItemIcon>{item.icon}</ListItemIcon>}
              <ListItemText>{item.label}</ListItemText>
              {item.shortcut && (
                <Typography variant="caption" sx={{ ml: 2 }}>
                  {item.shortcut}
                </Typography>
              )}
            </MenuItem>
          ),
        )}
      </Menu>
    </>
  );
};

export { MenubarSeparator } from './Menubar.separator';
