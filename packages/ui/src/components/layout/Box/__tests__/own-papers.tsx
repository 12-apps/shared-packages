import { act, fireEvent, screen } from '@testing-library/react';
import * as React from 'react';

import type { OwnGround } from './Box.own-ground.cases';
import { EN_US_DATA_VIEWS_COPY } from '../../../../en-US.data-display';
import { EN_US_CODE_EDITOR_COPY } from '../../../../en-US.form';
import { EN_US_SETTING_CARD_COPY, EN_US_TABLE_FILTER_COPY } from '../../../../en-US.layout';
import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { EN_US_CATEGORY_SELECT_COPY } from '../../../../en-US.shared';
import { DataViewsCopyProvider } from '../../../data-display/DataViews/data-views-copy-context';
import { DataViewsGrid } from '../../../data-display/DataViews/DataViewsGrid';
import { ScheduleGrid } from '../../../data-display/ScheduleGrid/ScheduleGrid';
import { CategorySelect } from '../../../form/CategorySelect/CategorySelect';
import { CodeEditor } from '../../../form/CodeEditor/CodeEditor';
import { DateRangePicker } from '../../../form/DateRangePicker/DateRangePicker';
import { RichTextEditor } from '../../../form/RichTextEditor/RichTextEditor';
import { AppHeader } from '../../../navigation/AppHeader/AppHeader';
import { Breadcrumbs } from '../../../navigation/Breadcrumbs/Breadcrumbs';
import { NavigationMenu } from '../../../navigation/NavigationMenu/NavigationMenu';
import { SectionNav } from '../../../navigation/SectionNav/SectionNav';
import { Tabs } from '../../../navigation/Tabs/Tabs';
import { Text } from '../../../typography/Text/Text';
import { Dashboard } from '../../Dashboard/Dashboard';
import { Panel } from '../../Panel/Panel';
import { SettingCard } from '../../SettingCard/SettingCard';
import { SettingGroup } from '../../SettingCard/SettingGroup';
import { SettingToggle } from '../../SettingCard/SettingToggle';
import { SettingsLayout } from '../../SettingsLayout/SettingsLayout';
import { Sidebar } from '../../Sidebar/Sidebar';
import { TableFilter } from '../../TableFilter/TableFilter';
import { TargetCard } from '../../TargetCard/TargetCard';

const noop = (): void => undefined;
/** A host's words: with no ink of their own, and in the package's `Text`. */
const WORDS = <><p>Words</p><Text>Said</Text><Text color="secondary">Quiet</Text></>;
const PLACES = [{ id: 'a', label: 'First', href: '#a' }, { id: 'b', label: 'Second', href: '#b' }];
const STOPS = PLACES.map((place) => ({ ...place, icon: <span>Icon</span> }));
const SECTIONS = [{ id: 'g', label: 'Group', items: PLACES }];
const TABS = [{ id: 'a', label: 'First', content: 'One' }, { id: 'b', label: 'Second', content: 'Two' }];
const ROWS = [{ id: 'a', name: 'First' }];
const Anchor = (props: React.ComponentProps<'a'>): React.JSX.Element => <a {...props} />;
const press = (name: RegExp) => async (): Promise<void> => {
  await act(async () => { fireEvent.click(screen.getAllByRole('button', { name })[0] as Element); });
};

/** The web parts that paint a paper of their own, each with words that state no ink: they read there as they do on the page (FUT-8028). */
export const OWN_PAPERS: Readonly<Record<string, OwnGround>> = {
  Panel: { part: <Panel title="Title" hint="Hint" aside="Aside">{WORDS}</Panel> },
  Sidebar: { part: <Sidebar open>{WORDS}</Sidebar> },
  'the glass Sidebar': { part: <Sidebar open variant="glass">{WORDS}</Sidebar> },
  'the panel of a TableFilter': {
    part: <TableFilter copy={EN_US_TABLE_FILTER_COPY} open onOpenChange={noop}><TableFilter.Layout><TableFilter.Panel onClearAll={noop}><TableFilter.Section title="Section">{WORDS}</TableFilter.Section></TableFilter.Panel></TableFilter.Layout></TableFilter>,
  },
  TargetCard: { part: <TargetCard heading="Heading" onClick={noop}>{WORDS}</TargetCard> },
  SettingCard: { part: <SettingCard copy={EN_US_SETTING_CARD_COPY} title="Title" summary="Summary" defaultOpen onSave={noop}>{WORDS}</SettingCard> },
  SettingGroup: { part: <SettingGroup copy={EN_US_SETTING_CARD_COPY} title="Title" inactiveHint="Hint" checked onChange={noop}>{WORDS}</SettingGroup> },
  SettingToggle: { part: <SettingToggle copy={EN_US_SETTING_CARD_COPY} title="Title" summary={<span>Summary</span>} titleAction={<span>Help</span>} checked onChange={noop} /> },
  'the card rail of a SettingsLayout': { part: <SettingsLayout title="Settings" groups={SECTIONS} activeItemId="a" railVariant="card">{WORDS}</SettingsLayout> },
  'the section header of a SettingsLayout': { part: <SettingsLayout title="Settings" groups={SECTIONS} activeItemId="a" navVariant="drilldown" indexHref="#" linkComponent={Anchor} sectionTitle="First" sectionDescription="About it">{WORDS}</SettingsLayout> },
  'the further filters of a Dashboard': { part: <Dashboard><Dashboard.MoreFilters>{WORDS}</Dashboard.MoreFilters></Dashboard>, open: press(/filter/iu) },
  ScheduleGrid: { part: <ScheduleGrid aria-label="Week" corner={WORDS} columns={[{ label: 'Mon' }]} groups={[{ title: 'Group', rows: [{ id: 'a', label: 'Row' }] }]} cell={() => ({ blocks: [] })} /> },
  'the pinned toolbar of a DataViewsGrid': { part: <DataViewsCopyProvider copy={EN_US_DATA_VIEWS_COPY}><DataViewsGrid stickyToolbar rows={ROWS} columns={[{ id: 'name', header: 'Name', accessor: 'name' }]} fields={[]} getRowId={(row) => row.id} testIdPrefix="grid" /></DataViewsCopyProvider> },
  'an open CategorySelect': { part: <CategorySelect mode="single" copy={EN_US_CATEGORY_SELECT_COPY} options={[{ id: 'a', name: 'First' }]} value={null} onChange={noop} />, open: press(/./u) },
  'a DateRangePicker with its fields beside': { part: <DateRangePicker value={{ from: null, to: null }} onChange={noop} locale="en-US" quickRanges={[]} numberOfMonths={1} fieldsPlacement="beside" renderFields={() => WORDS} /> },
  'the toolbar of a RichTextEditor': { part: <RichTextEditor value="" maxLength={10} toolbar={{ customItems: [{ id: 'own', label: 'Own', icon: <span>Own</span>, action: noop }] }} /> },
  CodeEditor: { part: <CodeEditor language="json" copy={EN_US_CODE_EDITOR_COPY} value="" /> },
  AppHeader: { part: <AppHeader position="static" meta="Meta" actions={<span>Act</span>}>{WORDS}</AppHeader> },
  'elevated Breadcrumbs': { part: <Breadcrumbs variant="elevated" copy={{ showMore: 'More', moreItems: 'More items' }} items={[{ label: 'Home', href: '#' }, { label: 'Late', active: true }]} /> },
  NavigationMenu: { part: <NavigationMenu items={PLACES} logo={<span>Logo</span>} /> },
  'the vertical NavigationMenu': { part: <NavigationMenu variant="vertical" items={PLACES} logo={<span>Logo</span>} /> },
  'the rail of a SectionNav': { part: <SectionNav layout="rail" label="Places" heading="Heading" destinations={STOPS} copy={EN_US_SECTION_NAV_COPY} /> },
  'the bar of a SectionNav': { part: <SectionNav layout="bar" label="Places" destinations={STOPS} copy={EN_US_SECTION_NAV_COPY} /> },
  'pinned Tabs': { part: <Tabs sticky closeTabLabel="Close" items={TABS} value="a" onChange={noop} /> },
};
