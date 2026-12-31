import * as React from 'react';

import { brandInkCases } from './brand-ink.cases';
import { familyInkCases, SCHEMES, type Brand, type Mode, type Renderer, type Stated } from './family-ink.cases';
import { inkBandCases } from './ink-band.cases';
import { onGroundCases } from './on-ground.cases';
import { ThemeScope } from '../../../provider/ThemeScope.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { Alert } from '../../data-display/Alert/Alert.native';
import { AlertDialog } from '../../data-display/AlertDialog/AlertDialog.native';
import { Carousel } from '../../data-display/Carousel/Carousel.native';
import { DataGrid } from '../../data-display/DataGrid/DataGrid.native';
import { HoverCard } from '../../data-display/HoverCard/HoverCard.native';
import { InteractiveTooltip } from '../../data-display/InteractiveTooltip/InteractiveTooltip.native';
import { Popover } from '../../data-display/Popover/Popover.native';
import { Sheet } from '../../data-display/Sheet/Sheet.native';
import { StatCard } from '../../data-display/StatCard/StatCard.native';
import { Table } from '../../data-display/Table/Table.native';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { Modal } from '../../feedback/Modal/Modal.native';
import { StackedModal } from '../../feedback/StackedModal/StackedModal.native';
import { ToastSurface } from '../../feedback/ToastLayer/ToastCard.native';
import { UsableModal } from '../../feedback/UsableModal/UsableModal.native';
import { Button } from '../../form/Button/Button.native';
import { HeaderButton } from '../../form/HeaderButton/HeaderButton.native';
import { Toggle } from '../../form/Toggle/Toggle.native';
import { Accordion, AccordionDetails, AccordionSummary } from '../../layout/Accordion/Accordion.native';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';
import { Drawer } from '../../layout/Drawer/Drawer.native';
import { Panel } from '../../layout/Panel/Panel.native';
import { SettingCard } from '../../layout/SettingCard/SettingCard.native';
import { Sidebar } from '../../layout/Sidebar/Sidebar.native';
import { TableFilter } from '../../layout/TableFilter/TableFilter.native';
import { AppHeader } from '../../navigation/AppHeader/AppHeader.native';
import { ContextMenu } from '../../navigation/ContextMenu/ContextMenu.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';
import { Link } from '../../navigation/Link/Link.native';
import { FixedLayer } from '../../utility/FixedLayer/FixedLayer.native';
import { Blockquote } from '../Blockquote/Blockquote.native';
import { Code } from '../Code/Code.native';
import { Heading } from '../Heading/Heading.native';
import { Paragraph } from '../Paragraph/Paragraph.native';
import { Text } from '../Text/Text.native';

const themeOf = (mode: Mode, stated: Stated, brand?: Brand) => {
  const { page, paper, body, muted, primary } = SCHEMES[mode];
  const built = createUiTheme({ mode, palette: { primary, ...brand, background: { default: page, paper } } });
  return { ...built, palette: { ...built.palette, text: { ...built.palette.text, primary: body, secondary: muted } }, ...stated };
};

const renderer: Renderer = {
  parts: { Text, Paragraph, Heading, Link, Code, Blockquote, Box },
  themed: (mode, stated, brand) => {
    const theme = themeOf(mode, stated, brand);
    return { theme, wrap: (children) => <UiProvider theme={theme}>{children}</UiProvider> };
  },
  Respread: function Respread({ change, children }) {
    const outer = useUiTheme();
    return <UiThemeContext.Provider value={{ ...outer, ...change }}>{children}</UiThemeContext.Provider>;
  },
  fresh: {
    UiProvider: (theme, children) => <UiProvider theme={theme as UiTheme}>{children}</UiProvider>,
    ThemeScope: (theme, children) => <ThemeScope theme={theme as UiTheme}>{children}</ThemeScope>,
  },
  overlays: { Card, Dialog, AlertDialog, StackedModal, Drawer, DropdownMenu, ContextMenu, Popover, HoverCard, Sheet, Modal, UsableModal, Tooltip, InteractiveTooltip, FixedLayer, ToastSurface, Accordion, AccordionSummary, AccordionDetails, Panel, SettingCard, Sidebar, Alert, StatCard, AppHeader, TableFilter, DataGrid, Table, Carousel, Button, Toggle, HeaderButton },
  papers: [],
  glazed: [],
  // The disabled look takes the place of the gradient there.
  veils: [
    ['disabled gradient Button', (words) => <Button variant="gradient" disabled>{words}</Button>],
    ['loading gradient Button', (words) => <Button variant="gradient" loading>{words}</Button>],
  ],
  fills: [],
  nested: (mode, stated, children) => (
    <UiProvider theme={themeOf(mode, stated)}>
      <UiProvider theme={themeOf(mode === 'light' ? 'dark' : 'light', stated)}>{children}</UiProvider>
    </UiProvider>
  ),
};

familyInkCases(renderer);
brandInkCases(renderer);
inkBandCases(renderer);
onGroundCases(renderer);
