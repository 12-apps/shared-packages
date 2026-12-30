import * as React from 'react';

import { EN_US_CAROUSEL_COPY, EN_US_DATA_VIEWS_COPY } from '../../../../en-US.data-display';
import { EN_US_RICH_EDITOR_TOOLBAR_COPY } from '../../../../en-US.form';
import { PT_BR_PASSWORD_STRENGTH_COPY } from '../../../../pt-BR';
import { Icon } from '../../../../icons/Icon';
import { ThemeScope } from '../../../../provider/ThemeScope';
import { Alert } from '../../../data-display/Alert/Alert';
import { AlertDialog } from '../../../data-display/AlertDialog/AlertDialog';
import { Carousel } from '../../../data-display/Carousel/Carousel';
import { Chart } from '../../../data-display/Chart/Chart';
import { Chip } from '../../../data-display/Chip/Chip';
import { BaseListCard } from '../../../data-display/DataViews/base-list-card';
import { DataViewsCopyProvider } from '../../../data-display/DataViews/data-views-copy-context';
import { ScheduleGrid } from '../../../data-display/ScheduleGrid/ScheduleGrid';
import { firstDays, LIVE_WEEK } from '../../../data-display/ScheduleGrid/__tests__/gone.fixture';
import { StatCard } from '../../../data-display/StatCard/StatCard';
import { Timeline } from '../../../data-display/Timeline/Timeline';
import { Tooltip } from '../../../data-display/Tooltip/Tooltip';
import { Dialog } from '../../../feedback/Dialog/Dialog';
import { Modal } from '../../../feedback/Modal/Modal';
import { Button } from '../../../form/Button/Button';
import { HeaderButton } from '../../../form/HeaderButton/HeaderButton';
import { Label } from '../../../form/Label/Label';
import { Menubar } from '../../../form/Menubar/Menubar';
import { PasswordStrength } from '../../../form/PasswordStrength/PasswordStrength';
import { Slider } from '../../../form/Slider/Slider';
import { Textarea } from '../../../form/Textarea/Textarea';
import { Toggle } from '../../../form/Toggle/Toggle';
import { AppHeader } from '../../../navigation/AppHeader/AppHeader';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';
import { HERE } from '../../../typography/__tests__/family-ink.cases';
import { Blockquote } from '../../../typography/Blockquote/Blockquote';
import { Text } from '../../../typography/Text/Text';
import { Accordion, AccordionDetails, AccordionSummary } from '../../Accordion/Accordion';
import { Box } from '../../Box/Box';
import { Panel } from '../../Panel/Panel';

const MENU = [{ id: 'file', label: 'File' }, { id: 'edit', label: 'Edit' }];
const nothing = (): void => undefined;

/** What the Card's own inks would turn, were they to reach it. */
const HELD = <><Button variant="outline" color="neutral">End</Button><Button variant="outline" color="info">Info</Button><Icon name="ArrowBack" color="primary" /></>;
const ENTRIES = [{ id: 'a', title: 'Opened', timestamp: '10:00', icon: HELD }, { id: 'b', title: 'Closed', timestamp: '11:00' }];
const MONTHS = [{ name: 'Jan', sold: 1 }, { name: 'Feb', sold: 2 }];
const BARS = ['default', 'glass', 'gradient', 'elevated', 'minimal', 'bordered'] as const;

/** Parts with a ground of their own, never told about the Card, and what they hold. */
export const UNTOLD: Readonly<Record<string, React.ReactElement>> = {
  ...Object.fromEntries(BARS.map((variant) => [`${variant} Menubar`, <Menubar key={variant} ariaLabel="Bar" variant={variant} items={MENU} logo={HELD} endContent={HELD} />])),
  'filled Menubar': <Menubar ariaLabel="Bar" color="primary" items={MENU} endContent={HELD} />,
  Carousel: <Carousel variant="cards" copy={EN_US_CAROUSEL_COPY} items={[{ id: 'a', content: HELD }, { id: 'b', content: 'Two' }]} />,
  ScheduleGrid: <ScheduleGrid {...LIVE_WEEK} {...firstDays(3)} />,
  Chart: <Chart title="Sold" subtitle="By month" animate={false} data={MONTHS} series={[{ dataKey: 'sold', name: 'Sold' }]} />,
  'loading Chart': <Chart loading data={MONTHS} />,
  Timeline: <Timeline items={ENTRIES} animated={false} />,
  'rich Textarea': <Textarea variant="rich" richEditorCopy={EN_US_RICH_EDITOR_TOOLBAR_COPY} value="Typed" onChange={nothing} />,
  Blockquote: <Blockquote variant="bordered">Quoted</Blockquote>,
  PasswordStrength: <PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value="abc" />,
  Chip: <Chip variant="outlined" label="1 rule" />,
  Accordion: <Accordion variant="glass" defaultExpanded><AccordionSummary>More</AccordionSummary><AccordionDetails>{HELD}</AccordionDetails></Accordion>,
  Panel: <Panel title="Title">{HELD}</Panel>,
  StatCard: <StatCard label="Sold" value="1" icon={HELD} />,
  AppHeader: <AppHeader position="static">{HELD}</AppHeader>,
  'gradient Alert': <Alert variant="gradient" animate={false}>{HELD}</Alert>,
  'glass Alert': <Alert variant="glass" animate={false}>{HELD}</Alert>,
  HeaderButton: <HeaderButton text="New" icon={<Icon name="ArrowBack" color="primary" />} />,
  'chosen Toggle': <Toggle value="a" selected>{HELD}</Toggle>,
};

/** A Card of its own, which names the ink of its words where it stands on another ground: the inks are the page's, the style is not key for key. */
export const ROW: React.ReactElement = (
  <NavigationProvider binding={HERE}>
    <DataViewsCopyProvider copy={EN_US_DATA_VIEWS_COPY}><BaseListCard variant="glass" title="Name" meta={[{ label: 'Beside it', value: '3' }]} value="10" leading={HELD} /></DataViewsCopyProvider>
  </NavigationProvider>
);

/** See-through parts, whose words stand on the Card itself. */
export const ON_THE_CARD: Readonly<Record<string, React.ReactElement>> = {
  Slider: <Slider label="Volume" defaultValue={50} />,
  Label: <Label>Name</Label>,
  'tinted Box': <Box tint={{ color: 'danger', alpha: 0.12 }}>Raw words<Text>Told</Text></Box>,
  'ThemeScope of the same theme': <ThemeScope theme={{}}><Text>Scoped</Text></ThemeScope>,
  'ThemeScope of its own': <ThemeScope theme={{ palette: { primary: '#aa2233' }, contrast: { text: 7 } }}><Text>Scoped</Text><Text color="secondary">Quiet</Text></ThemeScope>,
};

/** The same, opened from inside the Card. */
export const UNTOLD_OVERLAYS: Readonly<Record<string, React.ReactElement>> = {
  'glass Tooltip': <Tooltip title="Hint" variant="glass" open><button type="button">press</button></Tooltip>,
  'red AlertDialog': <AlertDialog open title="Delete" variant="destructive" icon={HELD} />,
  'glass Dialog': <Dialog open variant="glass" title="Sure">{HELD}</Dialog>,
  Modal: <Modal open onClose={nothing}>{HELD}</Modal>,
};
