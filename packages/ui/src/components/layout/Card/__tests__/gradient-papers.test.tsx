/** Which parts inside a web gradient Card stand on a paper of their own, and so on the page again (FUT-8028). */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTheme, ThemeProvider, useTheme, type Theme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { PT_BR_CAROUSEL_COPY, PT_BR_TABLE_FILTER_COPY } from '../../../../pt-BR';
import { createUiTheme } from '../../../../tokens/theme';
import { Carousel } from '../../../data-display/Carousel';
import { Chip } from '../../../data-display/Chip';
import { Popover } from '../../../data-display/Popover';
import { ScheduleGrid } from '../../../data-display/ScheduleGrid';
import { StatCard } from '../../../data-display/StatCard';
import { Table } from '../../../data-display/Table';
import { SonnerToast } from '../../../feedback/Sonner/SonnerToast';
import { Button } from '../../../form/Button';
import { Menubar } from '../../../form/Menubar';
import { Toggle } from '../../../form/Toggle';
import { Breadcrumbs } from '../../../navigation/Breadcrumbs';
import { AppHeader } from '../../../navigation/AppHeader';
import { NavigationMenu } from '../../../navigation/NavigationMenu';
import { SectionNavBar } from '../../../navigation/SectionNav/SectionNav.bar';
import { SectionNavRail } from '../../../navigation/SectionNav/SectionNav.rail';
import { Text } from '../../../typography/Text';
import { FixedLayer } from '../../../utility/FixedLayer';
import { TopLayer } from '../../../utility/TopLayer';
import { Accordion, AccordionDetails, AccordionSummary } from '../../Accordion';
import { Box } from '../../Box';
import { BoxButton } from '../../BoxButton';
import { SettingsLayout } from '../../SettingsLayout';
import { Sidebar } from '../../Sidebar';
import { TableFilter } from '../../TableFilter';
import { Card } from '../Card';

afterEach(cleanup);

const CRUMB_COPY = { showMore: 'm', moreItems: 'i' };
const none = (): void => undefined;
const rail = (variant: 'card' | 'divided') => (probe: React.ReactNode) => (
  <SettingsLayout title="s" railVariant={variant} groups={[{ id: 'g', label: 'g', items: [{ id: 'a', label: 'a', icon: probe }] }]} activeItemId="a">{null}</SettingsLayout>
);
const slide = (variant: 'cards' | 'default') => (probe: React.ReactNode) => <Carousel copy={PT_BR_CAROUSEL_COPY} variant={variant} items={[{ id: '1', content: <>{probe}</> }]} />;
const week = (at: 'chips' | 'corner' | 'adornment') => (probe: React.ReactNode) => (
  <ScheduleGrid
    aria-label="w"
    columns={[{ label: 'seg', adornment: at === 'adornment' ? probe : undefined }]}
    corner={at === 'corner' ? probe : undefined}
    groups={[{ rows: [{ id: 'r', label: 'r', chips: at === 'chips' ? probe : undefined }] }]}
    cell={() => ({ blocks: [] })}
  />
);

const NAV = { label: 'n', copy: { more: 'm', close: 'c', back: 'b' } as never, dataTestId: 'n', linkComponent: undefined, compact: false };

const PAPERS: Record<string, (probe: React.ReactNode) => React.ReactNode> = {
  'an Accordion': (probe) => <Accordion defaultExpanded><AccordionSummary>s</AccordionSummary><AccordionDetails>{probe}</AccordionDetails></Accordion>,
  'a fixed Sidebar': (probe) => <Sidebar>{probe}</Sidebar>,
  'a glass Sidebar': (probe) => <Sidebar variant="glass">{probe}</Sidebar>,
  'a card settings rail': rail('card'),
  'a cards slide': slide('cards'),
  'a TableFilter panel': (probe) => (
    <TableFilter open onOpenChange={none} copy={PT_BR_TABLE_FILTER_COPY}>
      <TableFilter.Layout><TableFilter.Panel onClearAll={none}>{probe}</TableFilter.Panel></TableFilter.Layout>
    </TableFilter>
  ),
  'a Popover': (probe) => <Popover open anchorEl={document.body} onClose={none}>{probe}</Popover>,
  'a Sonner toast': (probe) => <SonnerToast id="t" type="default" createdAt={0} dismissLabel="x" title={<>{probe}</>} visible onDismiss={none} />,
  'a painted FixedLayer': (probe) => <FixedLayer surface="paper">{probe}</FixedLayer>,
  'a painted FixedLayer drawn in place': (probe) => <FixedLayer surface="paper" disablePortal>{probe}</FixedLayer>,
  'a StatCard': (probe) => <StatCard label="l" value="1" icon={probe} />,
  'a Table': (probe) => <Table emptyText="e"><tbody><tr><td>{probe}</td></tr></tbody></Table>,
  'elevated Breadcrumbs': (probe) => <Breadcrumbs variant="elevated" copy={CRUMB_COPY} items={[{ label: 'a', icon: probe }]} />,
  'an AppHeader': (probe) => <AppHeader>{probe}</AppHeader>,
  'a BoxButton with the browser\'s own face': (probe) => <BoxButton>{probe}</BoxButton>,
  'a Menubar': (probe) => <Menubar ariaLabel="m" items={[]} endContent={probe} />,
  'a NavigationMenu': (probe) => <NavigationMenu items={[]} endContent={probe} />,
  'a TopLayer': (probe) => <TopLayer open onClose={none} label="l">{probe}</TopLayer>,
  'a SectionNav bar': (probe) => <SectionNavBar {...NAV} destinations={[{ id: 'a', label: 'a', icon: probe, href: '#a' }]} />,
  'a SectionNav rail': (probe) => <SectionNavRail {...NAV} destinations={[{ id: 'a', label: 'a', icon: probe, href: '#a' }]} />,
  "a week grid's name cell": week('chips'),
  "a week grid's corner": week('corner'),
  "a week grid's day header": week('adornment'),
};
const CLEAR: Record<string, (probe: React.ReactNode) => React.ReactNode> = {
  'a glass Table': (probe) => <Table emptyText="e" variant="glass"><tbody><tr><td>{probe}</td></tr></tbody></Table>,
  'a BoxButton with its background taken off': (probe) => <BoxButton sx={{ background: 'none' }}>{probe}</BoxButton>,
  'a transparent Menubar': (probe) => <Menubar ariaLabel="m" items={[]} transparent endContent={probe} />,
  'an unpainted FixedLayer drawn in place': (probe) => <FixedLayer disablePortal>{probe}</FixedLayer>,
  'a floating Sidebar': (probe) => <Sidebar variant="floating">{probe}</Sidebar>,
  'a collapsible Sidebar': (probe) => <Sidebar variant="collapsible">{probe}</Sidebar>,
  'a divided settings rail': rail('divided'),
};

const PAGE = createTheme(muiThemeOptionsFrom(createUiTheme()));
/** The theme read inside `part`, in a gradient Card. */
function themeIn(part: (probe: React.ReactNode) => React.ReactNode): Theme | undefined {
  const read = vi.fn<(theme: Theme) => void>();
  const Probe = () => { read(useTheme()); return null; };
  render(<ThemeProvider theme={PAGE}><Card variant="gradient">{part(<Probe />)}</Card></ThemeProvider>);
  expect(read).toHaveBeenCalled();
  return read.mock.lastCall?.[0];
}

describe('papers in a web gradient Card (FUT-8028)', () => {
  it.each(Object.entries(PAPERS))('%s stands on the page, with exactly its palette', (_name, part) => {
    const inside = themeIn(part);
    expect(inside?.grounds).toBeUndefined();
    expect(inside?.palette).toBe(PAGE.palette);
  });

  it.each(Object.entries(CLEAR))('%s stands on the gradient', (_name, part) => {
    expect(themeIn(part)?.grounds?.length).toBeGreaterThan(0);
  });

  it("a host's own ThemeProvider inside the Card paints as it does on the page", () => {
    const own = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' })));
    const parts = (at: string) => (
      <ThemeProvider theme={own}>
        <Button dataTestId={`button ${at}`}>a</Button>
        <Button variant="outline" dataTestId={`outline ${at}`}>a</Button>
        <Chip label="a" variant="soft" color="danger" dataTestId={`chip ${at}`} />
        <Toggle value="a" selected dataTestId={`toggle ${at}`}>a</Toggle>
        <Text dataTestId={`text ${at}`}>a</Text>
        <Box bg="paper"><Text dataTestId={`paper ${at}`}>a</Text></Box>
      </ThemeProvider>
    );
    render(<ThemeProvider theme={PAGE}>{parts('page')}<Card variant="gradient">{parts('card')}</Card></ThemeProvider>);
    for (const id of ['button', 'outline', 'chip', 'toggle', 'text', 'paper']) {
      const paint = (at: string) => { const { color, backgroundColor, borderTopColor } = window.getComputedStyle(screen.getByTestId(`${id} ${at}`)); return { color, backgroundColor, borderTopColor }; };
      expect(paint('card'), id).toEqual(paint('page'));
    }
  });
});
