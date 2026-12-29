import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { brandInkCases } from './brand-ink.cases';
import { familyInkCases, SCHEMES, type Brand, type Mode, type Renderer, type Stated } from './family-ink.cases';
import { inkBandCases } from './ink-band.cases';
import { onGroundCases } from './on-ground.cases';
import { ThemeScope } from '../../../provider/ThemeScope';
import { AlertDialog } from '../../data-display/AlertDialog/AlertDialog';
import { HoverCard } from '../../data-display/HoverCard/HoverCard';
import { InteractiveTooltip } from '../../data-display/InteractiveTooltip/InteractiveTooltip';
import { Popover } from '../../data-display/Popover/Popover';
import { Sheet } from '../../data-display/Sheet/Sheet';
import { Tooltip } from '../../data-display/Tooltip/Tooltip';
import { Dialog } from '../../feedback/Dialog/Dialog';
import { Modal } from '../../feedback/Modal/Modal';
import { StackedModal } from '../../feedback/StackedModal/StackedModal';
import { ToastSurface } from '../../feedback/ToastLayer/ToastCard';
import { UsableModal } from '../../feedback/UsableModal/UsableModal';
import { Box } from '../../layout/Box/Box';
import { Card } from '../../layout/Card/Card';
import { Drawer } from '../../layout/Drawer/Drawer';
import { ContextMenu } from '../../navigation/ContextMenu/ContextMenu';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu';
import { Link } from '../../navigation/Link/Link';
import { FixedLayer } from '../../utility/FixedLayer/FixedLayer';
import { Blockquote } from '../Blockquote/Blockquote';
import { Code } from '../Code/Code';
import { Heading } from '../Heading/Heading';
import { Paragraph } from '../Paragraph/Paragraph';
import { Text } from '../Text/Text';

const themeOf = (mode: Mode, stated: Stated, brand?: Brand) => {
  const { page, paper, body, muted, primary } = SCHEMES[mode];
  const palette = { mode, primary: { main: brand?.primary ?? primary }, ...(brand ? { secondary: { main: brand.secondary } } : {}), background: { default: page, paper }, text: { primary: body, secondary: muted } };
  return Object.assign(createTheme({ palette }), stated);
};

const renderer: Renderer = {
  parts: { Text, Paragraph, Heading, Link, Code, Blockquote, Box },
  themed: (mode, stated, brand) => {
    const theme = themeOf(mode, stated, brand);
    return { theme, wrap: (children) => <ThemeProvider theme={theme}>{children}</ThemeProvider> };
  },
  Respread: ({ change, children }) => <ThemeProvider theme={(outer: Theme) => ({ ...outer, ...change })}>{children}</ThemeProvider>,
  fresh: {
    ThemeProvider: (theme, children) => <ThemeProvider theme={theme as Theme}>{children}</ThemeProvider>,
    ThemeScope: (theme, children) => <ThemeScope theme={theme as Theme}>{children}</ThemeScope>,
  },
  overlays: { Card, Dialog, AlertDialog, StackedModal, Drawer, DropdownMenu, ContextMenu, Popover, HoverCard, Sheet, Modal, UsableModal, Tooltip, InteractiveTooltip, FixedLayer, ToastSurface },
  nested: (mode, stated, children) => (
    <ThemeProvider theme={themeOf(mode, stated)}>
      <ThemeProvider theme={themeOf(mode === 'light' ? 'dark' : 'light', stated)}>{children}</ThemeProvider>
    </ThemeProvider>
  ),
};

familyInkCases(renderer);
brandInkCases(renderer);
inkBandCases(renderer);
onGroundCases(renderer);
