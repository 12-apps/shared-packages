/**
 * WHAT STANDS ON A GROUND A PART PAINTS ITSELF, inside a clickable gradient Card (FUT-8028).
 *
 * The Card hands down inks and roles calculated on its fills. A part that paints the page's paper over them is
 * drawn as on the page; one whose own ground lets the Card through still reads as well as on the page, or as well
 * as the theme declares, on every fill the Card takes at rest and under a pointer.
 */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SpecChart, parseChartSpec } from '../../charts/index.native';
import { REGION_MAP_CENTER, REGION_MAP_COPY, REGION_MAP_WITH_EXCLUSIONS } from '../../components/data-display/RegionMap/RegionMap.fixtures';
import { RegionMap } from '../../components/data-display/RegionMap/RegionMap.native';
import { Alert } from '../../components/data-display/Alert/Alert.native';
import { Avatar } from '../../components/data-display/Avatar/Avatar.native';
import { Chart } from '../../components/data-display/Chart/Chart.native';
import { MapPreview } from '../../components/data-display/MapPreview/MapPreview.native';
import { ScheduleGrid } from '../../components/data-display/ScheduleGrid/ScheduleGrid.native';
import { StepCardList } from '../../components/data-display/StepCardList/StepCardList.native';
import { StatCard } from '../../components/data-display/StatCard/StatCard.native';
import { Timeline } from '../../components/data-display/Timeline/Timeline.native';
import { TimingDiagram } from '../../components/data-display/TimingDiagram/TimingDiagram.native';
import { Dialog } from '../../components/feedback/Dialog/Dialog.native';
import { Modal } from '../../components/feedback/Modal/Modal.native';
import { ModalStackProvider, StackedModal } from '../../components/feedback/StackedModal/index.native';
import { TutorialOverlay } from '../../components/feedback/TutorialOverlay/index.native';
import { UsableModal } from '../../components/feedback/UsableModal/UsableModal.native';
import { AddressAutocomplete } from '../../components/form/AddressAutocomplete/index.native';
import { Button } from '../../components/form/Button/Button.native';
import { Calendar } from '../../components/form/Calendar/Calendar.native';
import { CategorySelect } from '../../components/form/CategorySelect/index.native';
import { CodeEditor } from '../../components/form/CodeEditor/CodeEditor.native';
import { Command } from '../../components/form/Command/index.native';
import { DateRangePicker } from '../../components/form/DateRangePicker/DateRangePicker.native';
import { FormHoldProvider, useFormHold } from '../../components/form/FormHold/FormHold';
import { InputOTP } from '../../components/form/InputOTP/InputOTP.native';
import { Menubar } from '../../components/form/Menubar/index.native';
import { PasswordStrength } from '../../components/form/PasswordStrength/PasswordStrength.native';
import { PickerSheet } from '../../components/form/PickerSheet/index.native';
import { Textarea } from '../../components/form/Textarea/Textarea.native';
import { ToggleGroup } from '../../components/form/ToggleGroup/ToggleGroup.native';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../../components/layout/Accordion/Accordion.native';
import { Box } from '../../components/layout/Box/Box.native';
import { BoxButton } from '../../components/layout/BoxButton/BoxButton.native';
import { nativeGradient } from '../../components/layout/Card/Card.look.native';
import { Card } from '../../components/layout/Card/Card.native';
import { Drawer } from '../../components/layout/Drawer/index.native';
import { SettingsLayout } from '../../components/layout/SettingsLayout/SettingsLayout.native';
import { SettingsSectionChips } from '../../components/layout/SettingsLayout/SettingsSectionChips.native';
import { TableFilter } from '../../components/layout/TableFilter/TableFilter.native';
import { CommandPalette } from '../../components/navigation/CommandPalette/index.native';
import { DropdownMenu } from '../../components/navigation/DropdownMenu/index.native';
import { NavigationProvider } from '../../components/navigation/Link/navigation-context';
import { Code } from '../../components/typography/Code/Code.native';
import { Text } from '../../components/typography/Text/Text.native';
import { PortalHost } from '../../components/utility/Portal/PortalHost.native';
import { PullRefreshIndicator } from '../../components/utility/PullRefresh/PullRefreshIndicator.native';
import { layOut, type LaidOut } from '../../platform/__tests__/laid-out';
import { PT_BR_ADDRESS_AUTOCOMPLETE_COPY, PT_BR_CATEGORY_SELECT_COPY, PT_BR_COMMAND_PALETTE_COPY } from '../../pt-BR';
import { PT_BR_MAP_PREVIEW_COPY, PT_BR_TIMING_DIAGRAM_COPY } from '../../pt-BR.data-display';
import { PT_BR_TUTORIAL_COPY } from '../../pt-BR.feedback';
import { PT_BR_CODE_EDITOR_COPY, PT_BR_PASSWORD_STRENGTH_COPY } from '../../pt-BR.form';
import { PT_BR_TABLE_FILTER_COPY } from '../../pt-BR.layout';
import { exactSeen } from '../../tokens/__tests__/measure';
import { alpha, blend, decomposeColor } from '../../tokens/color';
import { createUiTheme, type UiTheme } from '../../tokens/theme';
import { UiProvider } from '../UiProvider.native';

const noop = (): void => undefined;
const binding = { useHref: (to: string) => to, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useNavigate: () => noop, useParams: () => ({}) };
const items = [
  { id: 'home', label: 'Home', description: 'The first page', category: 'Go', shortcut: 'Ctrl+H' },
  { id: 'orders', label: 'Orders', category: 'Go' },
];
const ROWS = [{ name: 'Jan', sales: 40 }, { name: 'Feb', sales: 30 }];
const chart = { data: ROWS, series: [{ dataKey: 'sales', name: 'Sales' }], title: 'Sales', subtitle: 'By month', animate: false };
const range = { value: { from: '2026-08-05', to: '2026-08-12' }, onChange: noop, now: new Date('2026-08-11T02:00:00.000Z'), timeZone: 'UTC', numberOfMonths: 1 as const };
const otp = { 'aria-label': 'Code', value: '12', onChange: noop };
const words = { secure: 'Hold', from: 'const a = 1;\nconst b = 2;' };
const settings = {
  title: 'Settings',
  activeItemId: 'profile',
  testIdPrefix: 's',
  groups: [{ id: 'g', label: 'Shop', items: [{ id: 'profile', label: 'Profile', status: 'ok' as const, statusLabel: 'On' }, { id: 'contact', label: 'Contact', status: 'attention' as const, statusText: 'Pending', statusLabel: 'Pending' }] }],
  children: null,
};

const tour = (step: number): React.ReactElement => (
  <TutorialOverlay active copy={PT_BR_TUTORIAL_COPY} initialStep={step} steps={['One', 'Two', 'Three'].map((title) => ({ id: title, title, content: 'Words', target: 'none' }))} />
);

function Uploading(): null {
  useFormHold('photo', true);
  return null;
}

/** Every part that paints a ground of its own under what it draws. */
const PARTS: Record<string, React.ReactElement> = {
  'AddressAutocomplete, unbound': <AddressAutocomplete copy={PT_BR_ADDRESS_AUTOCOMPLETE_COPY} label="Address" onSelect={noop} />,
  'Accordion, glass closed': (
    <Accordion variant="glass">
      <AccordionSummary>Order</AccordionSummary>
      <AccordionDetails>What was asked</AccordionDetails>
      <AccordionActions>Edit</AccordionActions>
    </Accordion>
  ),
  'Accordion, glass open': (
    <Accordion variant="glass" defaultExpanded>
      <AccordionSummary>Order</AccordionSummary>
      <AccordionDetails>What was asked</AccordionDetails>
      <AccordionActions>Edit</AccordionActions>
    </Accordion>
  ),
  'Accordion, disabled': (
    <Accordion variant="default" disabled>
      <AccordionSummary>Order</AccordionSummary>
      <AccordionDetails>What was asked</AccordionDetails>
      <AccordionActions>Edit</AccordionActions>
    </Accordion>
  ),
  'Alert, glass': <Alert variant="glass" title="Saved" description="It is done" pulse glow />,
  'Alert, gradient': <Alert variant="gradient" title="Saved" description="It is done" pulse glow />,
  'Alert, info': <Alert variant="info" title="Saved" description="It is done" pulse glow />,
  Avatar: <Avatar fallback="TS" variant="status" status="online" />,
  'Box, inverse': <Box bg="inverse"><Text ink="inverse">Now</Text></Box>,
  'Box, inverse-opaque': <Box bg="inverse-opaque"><Text ink="inverse">Now</Text></Box>,
  'Box, text tint': <Box tint={{ color: 'text', alpha: 0.12 }}><Text>Now</Text></Box>,
  'BoxButton, bare words': <BoxButton bg="paper" onClick={noop}>Pix</BoxButton>,
  'Button, held': <FormHoldProvider><Uploading /><Button type="submit">Save</Button></FormHoldProvider>,
  Calendar: <Calendar ariaLabel="Dates" locale="en-US" value={new Date(2026, 8, 14)} onChange={noop} />,
  CategorySelect: <CategorySelect mode="single" copy={PT_BR_CATEGORY_SELECT_COPY} options={[]} value={null} onChange={noop} />,
  Chart: <Chart {...chart} />,
  'Chart, glass': <Chart {...chart} variant="glass" />,
  'Chart, gradient': <Chart {...chart} variant="gradient" />,
  'Code, block': <Code variant="block" language="ts" copyable lineNumbers>{words.from}</Code>,
  'Code, highlight': <Code variant="highlight" language="ts" copyable>{words.from}</Code>,
  CodeEditor: <CodeEditor copy={PT_BR_CODE_EDITOR_COPY} language="typescript" value={words.from} />,
  Command: <Command open items={items} placeholder="Find" clearLabel="Clear" />,
  CommandPalette: <CommandPalette open copy={PT_BR_COMMAND_PALETTE_COPY} onClose={noop} commands={items.map((item) => ({ ...item, action: noop }))} />,
  DateRangePicker: <DateRangePicker {...range} />,
  'DateRangePicker, reversed': <DateRangePicker {...range} value={{ from: '2026-08-12', to: '2026-08-05' }} />,
  Dialog: <Dialog open onClose={noop} title="Sale">Words</Dialog>,
  'Dialog, glass': <Dialog open onClose={noop} glass pulse title="Sale">Words</Dialog>,
  DropdownMenu: <DropdownMenu open items={[{ id: 'e', label: 'Edit' }, { id: 'd', label: 'Delete', color: 'danger' }]} trigger="More" />,
  Drawer: <Drawer open onClose={noop}>Words</Drawer>,
  InputOTP: <InputOTP {...otp} />,
  'InputOTP, in error': <InputOTP {...otp} error />,
  'InputOTP, success': <InputOTP {...otp} color="success" autoFocus />,
  MapPreview: <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={{ lat: 10, lng: 20 }} animated={false} />,
  Menubar: <Menubar ariaLabel="Main" items={[{ id: 'f', label: 'File', children: [{ id: 'n', label: 'New' }] }, { id: 'h', label: 'Help' }]} />,
  Modal: <Modal open onClose={noop}>Words</Modal>,
  'Modal, glass': <Modal open onClose={noop} glass pulse>Words</Modal>,
  PasswordStrength: <PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value="abc" />,
  'PasswordStrength, dial': <PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value="abc" variant="circular" />,
  PickerSheet: <PickerSheet open title="Pick" searchPlaceholder="Find" searchLabel="Find" closeLabel="Close" foot="A note" onClose={noop} onPick={noop} items={[{ id: 'a', label: 'Drinks' }, { id: 'b', label: 'Juice', meta: 'Drinks', selected: true }]} />,
  PullRefreshIndicator: <PullRefreshIndicator phase="refreshing" status="Refreshing" />,
  RegionMap: <RegionMap regions={REGION_MAP_WITH_EXCLUSIONS} center={REGION_MAP_CENTER} circles={[{ radiusMetres: 3000 }]} copy={REGION_MAP_COPY} />,
  'RegionMap, list': <RegionMap listMode="shown" regions={REGION_MAP_WITH_EXCLUSIONS} center={REGION_MAP_CENTER} copy={REGION_MAP_COPY} />,
  ScheduleGrid: <ScheduleGrid columns={[{ label: 'Today', today: true }, { label: 'Next' }]} groups={[{ rows: [{ id: 'a', label: 'Ana', meta: 'over', metaTone: 'warning' }] }]} cell={(_row, day) => ({ blocks: [{ id: `b${day}`, label: `block ${day}`, tone: day === 0 ? 'onduty' : 'plan' }] })} />,
  'SettingsLayout, card rail': <SettingsLayout {...settings} railVariant="card" />,
  SettingsSectionChips: <SettingsSectionChips activeItemId="Profile" ariaLabel="Sections" testIdPrefix="s" items={['Profile', 'Contact'].map((label, at) => ({ id: label, label, status: at === 0 ? 'ok' as const : 'attention' as const, statusText: at === 0 ? undefined : 'Pending', statusLabel: 'Pending' }))} />,
  SpecChart: <SpecChart spec={parseChartSpec({ type: 'line', title: 'Sales', xAxis: { key: 'name' }, series: [{ key: 'sales', label: 'Sales' }] })} data={ROWS} />,
  StackedModal: <ModalStackProvider><StackedModal backLabel="Back" open onClose={noop} navigationTitle="Sale">Words</StackedModal></ModalStackProvider>,
  StatCard: <StatCard label="Income" value="12" />,
  StepCardList: <StepCardList items={[{ id: 'a', title: 'Name', state: 'done', answer: 'Ana' }, { id: 'b', title: 'Address', state: 'todo', detail: 'Later' }]} />,
  TableFilter: (
    <TableFilter open onOpenChange={noop} copy={PT_BR_TABLE_FILTER_COPY}>
      <TableFilter.Layout>
        <TableFilter.Main><Text>List</Text></TableFilter.Main>
        <TableFilter.Panel onClearAll={noop} ariaLabel="Filters"><Text color="secondary">Host words</Text></TableFilter.Panel>
      </TableFilter.Layout>
    </TableFilter>
  ),
  Textarea: <Textarea aria-label="Notes" value="words" onChange={noop} />,
  'Textarea, in error': <Textarea aria-label="Notes" error value="words" onChange={noop} />,
  'Textarea, focused': <Textarea aria-label="Notes" autoFocus value="words" onChange={noop} />,
  Timeline: <Timeline animated={false} items={[{ id: '1', title: 'Placed', description: 'We have it', timestamp: '10:00', metadata: { Order: '1' } }]} />,
  TimingDiagram: <TimingDiagram copy={PT_BR_TIMING_DIAGRAM_COPY} data={{ dns: 30, connect: 80, ssl: 120, request: 20, response: 250, total: 500 }} animated={false} />,
  ToggleGroup: <ToggleGroup look="framed" variant="exclusive" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} value="a" onChange={noop} />,
  TutorialOverlay: tour(1),
  'TutorialOverlay, last step': tour(2),
  'TutorialOverlay, in a PortalHost': <PortalHost>{tour(1)}</PortalHost>,
  UsableModal: <UsableModal backLabel="Back" open onClose={noop} title="Sale" footer="Total">Words</UsableModal>,
  'UsableModal, stacked': <UsableModal backLabel="Back" open layout="modal" onClose={noop} title="Sale" footer="Total">Words</UsableModal>,
};

const NONE = ['', 'transparent', 'rgba(0, 0, 0, 0)'];
const alphaOf = (color: string): number => decomposeColor(color).values[3] ?? 1;
const isColour = (value: string | null | undefined): value is string => /^(#|rgb)/.test(value ?? '') && !NONE.includes(value!);

interface Drawn {
  what: string;
  /** The part's own fills under it, the nearest first, each as the colours it is painted in. */
  layers: string[][];
  /** Whether the last of them lets nothing through. */
  onPaper: boolean;
  ink: string;
  /** In a layer over the screen, not in the Card. */
  over: boolean;
  kind: 'text' | 'mark' | 'edge';
}

/** What an element paints behind its children: its own colour, or the stops of a gradient drawn as its first child. */
function paintsOf(node: Element): string[] {
  const [first] = node.children;
  const stops = node.tagName === 'DIV' && first && !first.textContent ? [...first.querySelectorAll('stop')] : [];
  if (stops.length > 0) return stops.map((stop) => stop.getAttribute('stop-color')!).map((color, at) => alpha(color, Number(stops[at]!.getAttribute('stop-opacity') ?? alphaOf(color))));
  return [getComputedStyle(node).backgroundColor].filter(isColour);
}

/** Whether the last ground lets nothing through. */
const isPaper = (layers: readonly string[][]): boolean => layers.at(-1)?.every((paint) => alphaOf(paint) === 1) ?? false;

/** Every word and mark drawn, with the part's own grounds under it. */
function readInks(): Drawn[] {
  const edge = document.querySelector('[data-testid="around"]')!;
  return [...document.body.querySelectorAll('*')].filter((node) => !node.contains(edge)).flatMap((node) => {
    const over = !edge.contains(node);
    const layers: string[][] = [];
    for (let at: Element | null = node; at && at !== edge && !isPaper(layers); at = at.parentElement) {
      const paints = paintsOf(at);
      if (paints.length > 0) layers.push(paints);
    }
    const onPaper = isPaper(layers);
    const style = getComputedStyle(node);
    const own = [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim() !== '');
    const inks = [own ? style.color : '', node.getAttribute('fill'), node.getAttribute('stroke') ?? /stroke: ([^;]+)/.exec(node.getAttribute('style') ?? '')?.[1], style.borderTopWidth !== '0px' ? style.borderTopColor : ''];
    // A mark with nothing in it is its own fill, seen on its ring or on what is under it.
    const ring = style.borderTopWidth !== '0px' && isColour(style.borderTopColor) ? [style.borderTopColor] : undefined;
    const under = ring ? [ring] : layers.slice(1);
    const fill = node.childNodes.length === 0 && layers[0]?.[0] === style.backgroundColor ? [{ what: `${node.tagName} fill`, layers: under, onPaper: isPaper(under), over, ink: style.backgroundColor, kind: 'mark' as const }] : [];
    return [...fill, ...inks.flatMap((ink, at) => (isColour(ink) ? [{ what: `${node.tagName} ${node.textContent!.slice(0, 20)} ${at}`, layers, onPaper, over, ink, kind: (['text', 'mark', 'mark', 'edge'] as const)[at]! }] : []))];
  });
}

/** How well it is seen, at worst, with the part standing on each of these: an edge from inside it or from outside. */
const seen = ({ ink, layers, kind }: Drawn, behind: readonly string[]): number => {
  const outside = kind === 'edge' ? seen({ ink, layers: layers.slice(1), kind: 'mark' } as Drawn, behind) : 0;
  const grounds = [...layers].reverse().reduce<readonly string[]>((under, paints) => under.flatMap((ground) => paints.map((paint) => blend(ground, paint, alphaOf(paint)))), behind);
  return Math.max(outside, Math.min(...grounds.map((ground) => exactSeen(ink, ground))));
};

let sizes: LaidOut;
beforeEach(() => {
  sizes = layOut({ width: 1280, height: 800 }, { width: 336, height: 336 });
});
afterEach(() => {
  cleanup();
  sizes.undo();
  vi.restoreAllMocks();
});

const drawn = (ui: UiTheme, around: (part: React.ReactElement) => React.ReactElement, name: string): React.ReactElement => (
  <NavigationProvider binding={binding}><UiProvider theme={ui}>{around(PARTS[name]!)}</UiProvider></NavigationProvider>
);

async function inksOf(ui: UiTheme, around: (part: React.ReactElement) => React.ReactElement, name: string): Promise<Drawn[]> {
  render(drawn(ui, around, name));
  await sizes.settle();
  await sizes.settle();
  const read = readInks();
  cleanup();
  return read;
}

const onPage = (part: React.ReactElement): React.ReactElement => <Box testID="around">{part}</Box>;
const inCard = (part: React.ReactElement): React.ReactElement => <Card variant="gradient" interactive testID="around">{part}</Card>;

describe.each(['light', 'dark'] as const)('in a clickable gradient Card, %s', (mode) => {
  const ui = createUiTheme({ mode });
  const { paper } = ui.palette.background;
  const { grounds: card, typed: asTyped } = nativeGradient(ui, true);

  it.each(Object.keys(PARTS))('%s keeps the inks of the page on its own ground', async (name) => {
    const page = await inksOf(ui, onPage, name);
    const inside = await inksOf(ui, inCard, name);
    expect(inside.map(({ what }) => what)).toEqual(page.map(({ what }) => what));
    expect(page.some(({ layers }) => layers.length > 0)).toBe(true);

    const wrong = inside.flatMap((drawn, at) => {
      const typed = page[at]!;
      if (drawn.layers.length === 0) return [];
      if (drawn.onPaper && drawn.layers.join() === typed.layers.join()) return drawn.ink === typed.ink ? [] : [`${drawn.what}: ${drawn.ink}, not ${typed.ink}`];
      // A layer over the screen stands on the page; what is in the Card reads as on the page, or as it was typed on the Card.
      const [behind, was] = drawn.over ? [[paper], [paper]] : [card, drawn.kind === 'edge' ? [...asTyped, ...card] : asTyped];
      const least = Math.min(ui.contrast[drawn.kind === 'text' ? 'text' : 'nonText'], seen(typed, was), seen(typed, [paper]));
      return seen(drawn, behind) < least - 0.02 ? [`${drawn.what}: ${seen(drawn, behind).toFixed(2)}, under ${least.toFixed(2)}`] : [];
    });
    expect(wrong.join('; ')).toBe('');
  });

  // Drawn beside the words and not under them: the wash of the hue that pulses.
  it.each([
    'Alert, gradient',
    'Alert, glass',
  ])('%s pulses in the hue of the page', async (name) => {
    const read = async (around: typeof onPage): Promise<string> => {
      render(drawn(ui, around, name));
      await sizes.settle();
      const colour = getComputedStyle(document.querySelector('[data-testid="alert-pulse"]')!).backgroundColor;
      cleanup();
      return colour;
    };
    const typed = await read(onPage);
    expect(isColour(typed)).toBe(true);
    expect(await read(inCard)).toBe(typed);
  });
});
