import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import { inkOfText } from './family-ink.cases';
import { PT_BR_AUTOCOMPLETE_COPY, PT_BR_COMMAND_PALETTE_COPY } from '../../../pt-BR';
import { PT_BR_SECTION_NAV_COPY } from '../../../pt-BR.navigation';
import { Popover } from '../../data-display/Popover/Popover';
import { Autocomplete } from '../../form/Autocomplete/Autocomplete';
import { Command } from '../../form/Command/Command';
import { HeaderActions } from '../../form/HeaderActions/HeaderActions';
import { Menubar, MenubarGroup } from '../../form/Menubar/Menubar';
import { Box } from '../../layout/Box/Box';
import { Dashboard } from '../../layout/Dashboard/Dashboard';
import { CommandPalette } from '../../navigation/CommandPalette/CommandPalette';
import { NavigationMenu } from '../../navigation/NavigationMenu/NavigationMenu';
import { RailCreateMenu } from '../../navigation/SectionNav/SectionNav.railCreate';
import { Text } from '../Text/Text';

const NAMED = ['main', 'onFill', 'onSolid'] as const;
const words = (at: string) => <>{NAMED.map((ink) => <Text key={ink} color="primary" ink={ink}>{`${ink} ${at}`}</Text>)}</>;
const icon = words('opened');
const press = (name: RegExp | string) => () => void fireEvent.click(screen.getByRole('button', { name }));
const noop = () => undefined;

/** The library's own menus and lists that draw a node of the host's: each stands on the page's paper (FUT-8230). */
const OVERLAYS: [string, React.ReactElement, (() => void)?][] = [
  ['Popover that lets the page through', <Popover key="o" nonModal open anchorEl={document.body}>{icon}</Popover>],
  ['CommandPalette', <CommandPalette key="o" copy={PT_BR_COMMAND_PALETTE_COPY} open onClose={noop} commands={[{ id: 'a', label: 'a', icon, action: noop }]} />],
  ['Command', <Command key="o" open items={[{ id: 'a', label: 'a', icon }]} />],
  ['Menubar', <Menubar key="o" ariaLabel="bar" items={[{ id: 'a', label: 'open', children: [{ id: 'b', label: 'b', icon }] }]} />, press('open')],
  ['MenubarGroup', <MenubarGroup key="o" label="open" items={[{ id: 'b', label: 'b', icon }]} />, press('open')],
  ['RailCreateMenu', <RailCreateMenu key="o" menu={{ label: 'open', title: 't', icon: null, groups: [{ id: 'g', entries: [{ id: 'b', label: 'b', icon }] }] }} copy={PT_BR_SECTION_NAV_COPY} linkComponent={undefined} testId="rail" />, press('open')],
  ['HeaderActions', <HeaderActions key="o" moreLabel="more" actions={[{ id: 'a', text: 'a', icon: null }, { id: 'b', text: 'b', icon }]} />, press('more')],
  ['Dashboard.Info', <Dashboard key="o"><Dashboard.Info title="t" ariaLabel="info">{icon}</Dashboard.Info></Dashboard>, press('info')],
  ['Autocomplete', <Autocomplete key="o" copy={PT_BR_AUTOCOMPLETE_COPY} suggestions={[{ value: 'ab', label: 'ab' }]} value="a" onChange={noop} onSelect={noop} renderSuggestion={() => icon} />, () => {
    // jsdom has no scrollIntoView, which the list calls on its active row.
    Element.prototype.scrollIntoView ??= noop;
    // eslint-disable-next-line test-flakiness/no-focus-check -- opens the list, not a check of where the focus is.
    fireEvent.focus(screen.getByRole('combobox'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ab' } });
  }],
  ['NavigationMenu', <NavigationMenu key="o" variant="horizontal" items={[{ id: 'a', label: 'open', children: [{ id: 'b', label: 'b', icon }] }]} />, () => void fireEvent.mouseEnter(screen.getByText('open'))],
];

it.each(OVERLAYS.flatMap(([name, overlay, open]) => (['light', 'dark'] as const).map((mode) => [name, mode, overlay, open] as const)))(
  'reads the page in the list of a %s opened from a filled Box: %s',
  async (_name, mode, overlay, open) => {
    const theme = createTheme({ palette: { mode, primary: { main: mode === 'light' ? '#9fd8c4' : '#1c2b4a' } } });
    render(<ThemeProvider theme={theme}>{words('outside')}<Box bg="primary">{overlay}</Box></ThemeProvider>);
    open?.();
    await screen.findByText('main opened');
    for (const ink of NAMED) expect(inkOfText(`${ink} opened`), ink).toBe(inkOfText(`${ink} outside`));
  },
);
