/** Which parts inside a web gradient Card stand on a paper of their own, and so on the page again (FUT-8028). */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTheme, ThemeProvider, useTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { PT_BR_CAROUSEL_COPY, PT_BR_TABLE_FILTER_COPY } from '../../../../pt-BR';
import { createUiTheme } from '../../../../tokens/theme';
import { Carousel } from '../../../data-display/Carousel';
import { Popover } from '../../../data-display/Popover';
import { ScheduleGrid } from '../../../data-display/ScheduleGrid';
import { StatCard } from '../../../data-display/StatCard';
import { Table } from '../../../data-display/Table';
import { SonnerToast } from '../../../feedback/Sonner/SonnerToast';
import { Menubar } from '../../../form/Menubar';
import { Breadcrumbs } from '../../../navigation/Breadcrumbs';
import { NavigationMenu } from '../../../navigation/NavigationMenu';
import { SectionNavBar } from '../../../navigation/SectionNav/SectionNav.bar';
import { SectionNavRail } from '../../../navigation/SectionNav/SectionNav.rail';
import { FixedLayer } from '../../../utility/FixedLayer';
import { TopLayer } from '../../../utility/TopLayer';
import { Accordion, AccordionDetails, AccordionSummary } from '../../Accordion';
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
  'a StatCard': (probe) => <StatCard label="l" value="1" icon={probe} />,
  'a Table': (probe) => <Table emptyText="e"><tbody><tr><td>{probe}</td></tr></tbody></Table>,
  'elevated Breadcrumbs': (probe) => <Breadcrumbs variant="elevated" copy={CRUMB_COPY} items={[{ label: 'a', icon: probe }]} />,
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
  'a transparent Menubar': (probe) => <Menubar ariaLabel="m" items={[]} transparent endContent={probe} />,
  'a floating Sidebar': (probe) => <Sidebar variant="floating">{probe}</Sidebar>,
  'a collapsible Sidebar': (probe) => <Sidebar variant="collapsible">{probe}</Sidebar>,
  'a divided settings rail': rail('divided'),
};

/** The grounds read inside `part`, in a gradient Card. */
function groundsIn(part: (probe: React.ReactNode) => React.ReactNode): readonly string[] | undefined {
  const read = vi.fn<(grounds: readonly string[] | undefined) => void>();
  const Probe = () => { read(useTheme().grounds); return null; };
  render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme()))}><Card variant="gradient">{part(<Probe />)}</Card></ThemeProvider>);
  expect(read).toHaveBeenCalled();
  return read.mock.lastCall?.[0];
}

describe('papers in a web gradient Card (FUT-8028)', () => {
  it.each(Object.entries(PAPERS))('%s stands on the page', (_name, part) => {
    expect(groundsIn(part)).toBeUndefined();
  });

  it.each(Object.entries(CLEAR))('%s stands on the gradient', (_name, part) => {
    expect(groundsIn(part)?.length).toBeGreaterThan(0);
  });
});
