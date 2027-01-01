import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { lineOf, type Line } from './Form.inline.native';
import entries from '../../../../entries.native.json';

vi.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [null, vi.fn()] }));
vi.mock('react-native-webview', () => ({ WebView: () => null }));

/**
 * What the web gives each component of the native library in an inline form,
 * read from its web file, most of them measured in a browser too: whether it
 * breaks the line. A new component fails here until it has a row, and its
 * `inlineLevel`.
 */
const Button = ({ fullWidth }: { fullWidth?: boolean }): React.JSX.Element => <i data-full={fullWidth} />;
Button.inlineLevel = ({ fullWidth }: Readonly<Record<string, unknown>>) => fullWidth !== true;
const Box = (): React.JSX.Element => <i />;
Box.inlineLevel = false;
/** One of the caller's own, which says nothing. */
const Mine = (): React.JSX.Element | null => null;

type Row = [props: Record<string, unknown>, line: Line];
const shares: Row[] = [[{}, 'shares']];
const line: Row[] = [[{}, 'line'], [{ children: 'Mesa 4' }, 'line'], [{ children: <Button /> }, 'line']];
/** `sticky` stays in the flow, unlike `absolute`: it keeps its line. */
const inTheFlow: Row[] = [[{ position: 'sticky', top: 0 }, 'line']];
const nothingInPlace: Row[] = [true, false].flatMap((open): Row[] => [
  [{ open, children: <Box /> }, 'shares'],
  [{ open, children: 'Mesa 4' }, 'shares'],
]);
const asItHolds: Row[] = [
  [{ children: <Button /> }, 'shares'],
  [{ children: <Button fullWidth /> }, 'line'],
  [{ children: [<Button key="a" />, <Box key="b" />] }, 'line'],
  [{ children: [<Button key="a" />, <Mine key="b" />] }, 'measured'],
  [{ children: [<Mine key="a" />, <Box key="b" />] }, 'line'],
];
const sharesUnlessFull: Row[] = [[{ children: 'Ver' }, 'shares'], [{ fullWidth: true, children: 'Ver' }, 'line']];
const fieldLike: Row[] = [[{}, 'line'], [{ fullWidth: true }, 'line'], [{ fullWidth: false }, 'shares']];

/** What makes a flex box or a grid of any `Box`, whatever its `display` or its element. */
const LAID_OUT = [
  { direction: 'row' }, { align: 'center' }, { justify: 'center' }, { gap: 1 }, { gap: 0 }, { rowGap: 1 }, { columnGap: 1 }, { wrap: true }, { columns: 2 }, { rows: ['1fr'] },
];
const laidOut: Row[] = LAID_OUT.flatMap((props): Row[] => [
  [props, 'line'],
  [{ ...props, display: 'inline-flex' }, 'line'],
  [{ ...props, position: 'absolute' }, 'shares'],
]);
/** What sizes or places a `Box` among others and lays nothing out in it, so its `display` still says. */
const NOT_LAID_OUT = [{ wrap: false }, { flex: 1 }, { grow: 1 }, { alignSelf: 'center' }, { width: '100%' }];
const byItsDisplay: Row[] = [
  ...['inline', 'inline-block', 'inline-flex', 'none'].map((display): Row => [{ display }, 'shares']),
  ...['block', 'flex', 'grid'].map((display): Row => [{ display }, 'line']),
  ...NOT_LAID_OUT.flatMap((props): Row[] => [[{ ...props, display: 'inline-flex' }, 'shares'], [{ ...props, display: 'block' }, 'line']]),
];
/** A `Box` whose element the browser puts beside others, and one it gives a line. */
const inlineBox: Row[] = [...shares, ...laidOut, ...byItsDisplay, ...NOT_LAID_OUT.map((props): Row => [props, 'shares'])];
const blockBox: Row[] = [...line, ...laidOut, ...byItsDisplay, ...NOT_LAID_OUT.map((props): Row => [props, 'line'])];

const WEB: Record<string, Row[]> = {
  Accordion: line,
  AccordionActions: line,
  AccordionDetails: line,
  AccordionSummary: line,
  AddressAutocomplete: line,
  AddressServicesProvider: asItHolds,
  Alert: line,
  AlertDialog: nothingInPlace,
  AnimatedIcon: shares,
  AppFrame: line,
  'AppFrame.Column': line,
  'AppFrame.Main': line,
  'AppFrame.Row': line,
  AppleIcon: shares,
  AspectRatio: line,
  AsyncStateContainer: line,
  AppHeader: line,
  AppHeaderBrand: line,
  AppHeaderDetails: nothingInPlace,
  AppHeaderIdentity: line,
  AppHeaderStatus: line,
  Autocomplete: [...line, [{ multiple: true }, 'line']],
  Avatar: shares,
  AvatarGroup: line,
  Badge: [[{ children: <Box /> }, 'shares']],
  Banner: line,
  BaseCard: line,
  BaseListCard: line,
  Blockquote: line,
  BodyHeading: line,
  Box: [...blockBox, ...inlineBox.map(([props, is]): Row => [{ ...props, component: 'span' }, is]), ...inTheFlow, [{ position: 'sticky', component: 'span' }, 'shares'], [{ position: 'absolute' }, 'shares'], [{ position: 'fixed' }, 'shares'], [{ component: 'span' }, 'shares'], [{ display: 'inline-flex' }, 'shares'], [{ display: 'inline-flex', flex: 1 }, 'shares'], [{ component: 'span', display: 'flex' }, 'line']],
  BoxButton: inlineBox,
  BoxForm: blockBox,
  BoxImage: inlineBox,
  BoxInput: inlineBox,
  BoxLink: [
    ...shares,
    [{ children: 'Ver' }, 'shares'],
    [{ children: <Button /> }, 'shares'],
    [{ children: <Box /> }, 'line'],
    [{ p: 2, radius: 'md', wrap: false, children: 'Ver' }, 'shares'],
    ...['direction', 'align', 'justify', 'gap', 'rowGap', 'columnGap', 'wrap'].map((prop): Row => [{ [prop]: true, children: 'Ver' }, 'line']),
    [{ position: 'absolute', direction: 'row', children: <Box /> }, 'shares'],
    ...laidOut,
    ...byItsDisplay,
    [{ display: 'inline', children: <Box /> }, 'line'],
    [{ display: 'inline-block', children: <Box /> }, 'shares'],
  ],
  BreakAfter: [[{ text: 'a.b', after: '.' }, 'shares']],
  Breadcrumbs: line,
  Button: sharesUnlessFull,
  Calendar: line,
  Card: line,
  CardActions: line,
  CardActionsProvider: asItHolds,
  CardContent: line,
  CardGrid: line,
  CardHeader: line,
  CardKebab: shares,
  CardMedia: line,
  Carousel: line,
  CarouselArrows: line,
  CarouselIndicators: [[{}, 'shares'], [{ position: 'left' }, 'shares'], [{ position: 'below' }, 'line']],
  CarouselThumbnails: shares,
  CategoryField: line,
  CategorySelect: line,
  CepField: line,
  Chart: line,
  Checkbox: [[{}, 'shares'], [{ label: '' }, 'shares'], [{ label: null }, 'shares'], [{ label: 'Pago' }, 'line']],
  Chip: shares,
  ChoiceRow: [[{}, 'shares'], [{ children: <Button /> }, 'line']],
  Code: [[{}, 'shares'], [{ variant: 'inline' }, 'shares'], [{ variant: 'block' }, 'line'], [{ variant: 'highlight' }, 'line']],
  CodeEditor: line,
  Collapsible: line,
  CollapsibleChevron: shares,
  CollapsibleContent: line,
  Columns: line,
  Command: nothingInPlace,
  CommandEmpty: line,
  CommandGroup: line,
  CommandInput: line,
  CommandList: line,
  CommandLoading: line,
  CommandPalette: nothingInPlace,
  CommandSeparator: line,
  ConfirmAction: [
    [{ children: () => <Button /> }, 'shares'],
    [{ children: () => <Button fullWidth /> }, 'line'],
    [{ children: () => <Box /> }, 'line'],
    [{ children: () => null }, 'shares'],
  ],
  ConfirmActionDialog: shares,
  Container: line,
  ContextMenu: [
    [{ children: <Button /> }, 'shares'],
    [{ children: <Button fullWidth /> }, 'line'],
    [{ children: 'Mesa 4' }, 'line'],
    [{ children: [<Button key="a" />, <Button key="b" />] }, 'line'],
  ],
  ContentToolbar: line,
  // An absolute box laid over its parent's corner: it takes no line.
  CornerSeal: shares,
  CreatableSelect: line,
  Dashboard: line,
  'Dashboard.Action': asItHolds,
  'Dashboard.Body': line,
  // MUI's Breadcrumbs is a `nav`, a block, however short the trail.
  'Dashboard.Breadcrumb': [...line, [{ items: [{ label: 'Mesa 4' }] }, 'line']],
  // An inline-flex button. What it opens is drawn over the page and takes no line.
  'Dashboard.Export': [...shares, [{ label: 'Exportar', disabled: true }, 'shares']],
  'Dashboard.Header': line,
  // An inline-flex icon button; what it holds is in its popover, over the page.
  'Dashboard.Info': [...shares, [{ title: 'Mesa 4', children: <Box /> }, 'shares']],
  'Dashboard.Spacer': line,
  DataGrid: line,
  DataViewsBoard: line,
  DataViewsCopyProvider: asItHolds,
  DataViewsGrid: line,
  DataViewsScopeTabs: line,
  DataViewsTableBase: line,
  DayRuler: line,
  DateRangePicker: [[{}, 'shares'], [{ fieldsPlacement: 'beside' }, 'line']],
  DescriptionItem: line,
  Dialog: nothingInPlace,
  DetailColumns: line,
  DialogActions: line,
  DialogContent: line,
  DialogHeader: line,
  Drawer: nothingInPlace,
  DrawerContent: line,
  DrawerHeader: line,
  Drawing: line,
  DragContainerProvider: asItHolds,
  // The web's is `position: fixed`, laid over the page: it takes no line.
  Draggable: shares,
  // The web's drop line is an absolute box laid over the card it marks: it takes no line.
  DropIndicator: shares,
  DropdownMenu: [
    [{}, 'shares'],
    [{ trigger: <Button /> }, 'shares'],
    [{ trigger: <Button fullWidth /> }, 'line'],
    [{ trigger: 'Ver' }, 'line'],
  ],
  EmptyState: line,
  ErrorState: line,
  FacebookIcon: shares,
  Fact: line,
  FactList: line,
  FilterTrigger: shares,
  FixedLayer: nothingInPlace,
  FleetMap: line,
  FleetRoster: line,
  Form: line,
  FormContainer: line,
  FormControl: [...line, [{ fullWidth: false }, 'line']],
  FormErrorSnackbar: line,
  FormField: line,
  FormHoldProvider: asItHolds,
  FormLabel: line,
  FormMessage: line,
  GlyphIcon: shares,
  GoogleIcon: shares,
  HeaderActions: shares,
  HeaderButton: shares,
  Heading: line,
  HeatMap: line,
  HoverCard: [
    [{ children: 'Mesa 4' }, 'shares'],
    [{ trigger: <Button /> }, 'shares'],
    [{ trigger: <Button fullWidth /> }, 'line'],
  ],
  HtmlFrame: [...line, [{ width: 320, height: 200 }, 'line']],
  Icon: shares,
  Image: line,
  InfiniteScroll: [...line, [{ variant: 'horizontal', width: 0.5 }, 'line']],
  InkedIcon: shares,
  InlineConfirm: [[{ open: true }, 'line'], [{ open: false }, 'shares']],
  InlineText: [[{ children: 'Mesa 4' }, 'shares'], [{ children: 'Mesa 4', weight: 'medium' }, 'shares']],
  Input: fieldLike,
  InputOTP: line,
  InstallPrompt: line,
  InteractiveTooltip: line,
  InverseTheme: asItHolds,
  KeepTogether: [[{ children: 'a b' }, 'shares']],
  Label: [
    [{ children: 'Mesa 4' }, 'shares'],
    [{ helperText: '' }, 'shares'],
    [{ helperText: 'Só números' }, 'line'],
    [{ srOnly: true, helperText: 'Só números' }, 'shares'],
  ],
  LazyImage: shares,
  Ledger: line,
  Lightbox: [[{}, 'shares'], [{ isOpen: true }, 'shares'], [{ isOpen: false }, 'shares']],
  Link: [
    [{ children: 'Ver' }, 'shares'],
    [{ children: <Box /> }, 'line'],
    [{ appearance: 'button', children: <Box /> }, 'shares'],
  ],
  List: line,
  ListCardGroup: line,
  'List.Cell': line,
  'List.Item': line,
  LoadingState: line,
  MapPreview: line,
  MenuSelect: fieldLike,
  Menubar: line,
  MenubarGroup: shares,
  MenubarSeparator: line,
  Modal: nothingInPlace,
  ModalContent: line,
  ModalStackProvider: asItHolds,
  MultiSelectDropdown: [[{}, 'line'], [{ layout: 'inline' }, 'line'], [{ layout: 'stacked' }, 'line'], [{ layout: 'pill' }, 'shares']],
  NativeSelect: fieldLike,
  NavigationMenu: line,
  NavigationProvider: asItHolds,
  NotificationStatusNotice: line,
  NumberField: fieldLike,
  Pagination: line,
  Panel: line,
  Paragraph: [...line, [{ as: 'span' }, 'shares']],
  PasswordStrength: line,
  PickerSheet: nothingInPlace,
  PhoneInput: line,
  Popover: [...nothingInPlace, [{ open: true, nonModal: true }, 'shares']],
  Portal: [...nothingInPlace, ...asItHolds.map(([props, is]): Row => [{ ...props, disablePortal: true }, is])],
  PortalHost: asItHolds,
  Progress: [[{}, 'line'], [{ variant: 'circular' }, 'shares']],
  PullRefresh: asItHolds,
  PullRefreshIndicator: shares,
  QRCode: line,
  QrCamera: line,
  RadioGroup: line,
  RegionMap: line,
  Resizable: line,
  RichTextEditor: line,
  RowButton: [...line, [{ current: true }, 'line']],
  ScheduleGrid: line,
  Screen: line,
  ScrollArea: line,
  SearchPalette: line,
  SectionNav: line,
  SectionOnboarding: line,
  SelectField: line,
  SequenceResolver: nothingInPlace,
  Select: fieldLike,
  Separator: line,
  SettingCard: line,
  SettingGrid: line,
  SettingGroup: line,
  SettingToggle: line,
  SettingsLayout: line,
  SettingsSectionChips: line,
  SettingsStatusMarker: ['ok', 'off', 'new', 'attention', 'locked'].map((status): Row => [{ status }, 'shares']),
  ShareBar: line,
  Sheet: nothingInPlace,
  Sidebar: [...line, ...['fixed', 'glass', 'collapsible'].map((variant): Row => [{ variant }, 'line']), [{ variant: 'floating' }, 'shares']],
  SidebarContent: line,
  SidebarFooter: line,
  SidebarHeader: line,
  Skeleton: line,
  Slider: line,
  SonnerProvider: asItHolds,
  // An MUI Button: `fullWidth` (its default) is a block, else an inline-flex box.
  SocialLoginButton: fieldLike,
  SocialLoginContainer: line,
  Spacer: line,
  SpecChart: line,
  Stack: [...line, ...inTheFlow],
  StackedModal: nothingInPlace,
  StackedModalActions: asItHolds,
  StackedModalContent: line,
  StackedModalProvider: asItHolds,
  StatCard: line,
  StatusMark: line,
  StepCardList: line,
  Stepper: line,
  StorageProvider: asItHolds,
  SubmitButton: shares,
  Switch: line,
  Table: line,
  TableFilter: asItHolds,
  'TableFilter.CheckboxField': line,
  'TableFilter.Keyword': line,
  'TableFilter.Layout': line,
  'TableFilter.Main': line,
  'TableFilter.Panel': line,
  'TableFilter.RangeField': line,
  'TableFilter.Section': line,
  TagList: line,
  Tabs: line,
  TargetCard: line,
  Text: [
    [{ children: 'Mesa 4' }, 'shares'],
    [{ children: <Box /> }, 'shares'],
    [{ as: 'strong' }, 'shares'],
    [{ noWrap: true }, 'shares'],
    [{ preserveLines: true, children: 'Mesa 4\nMesa 5' }, 'shares'],
    [{ below: { width: 148, size: 12 } }, 'shares'],
    [{ lines: 0 }, 'shares'],
    [{ balance: true, noWrap: true }, 'shares'],
    ...[{ as: 'p' }, { as: 'div' }, { as: 'h2' }, { as: 'li' }, { display: 'block' }, { align: 'center' }, { truncate: true }, { lines: 1 }, { lines: 2 }, { balance: true }].map(
      (props): Row => [{ ...props, children: 'Mesa 4' }, 'line'],
    ),
  ],
  TextField: line,
  Textarea: [...line, [{ variant: 'autosize' }, 'line'], [{ fullWidth: false }, 'line']],
  ThemeScope: asItHolds,
  Timeline: line,
  TimingDiagram: line,
  Toast: line,
  ToastCard: line,
  ToastContainer: shares,
  Toaster: asItHolds,
  ToastFrame: asItHolds,
  ToastLane: line,
  ToastLayer: shares,
  ToastNote: line,
  ToastProvider: asItHolds,
  ToastSlot: line,
  ToastSlotContent: shares,
  ToastSurface: line,
  // A full-width one is `width: '100%'` itself: it takes the line with no box round it.
  Toggle: [[{ children: 'Ver' }, 'shares'], [{ children: <Button /> }, 'shares'], [{ fullWidth: true, children: 'Ver' }, 'shares']],
  ToggleGroup: sharesUnlessFull,
  Tooltip: asItHolds,
  TopLayer: nothingInPlace,
  // Out and unmounted it draws nothing; otherwise its views are blocks of their own, as the web's divs are.
  Transition: [[{ in: true }, 'line'], [{ in: false }, 'shares'], [{ in: false, unmountOnExit: false }, 'line']],
  // The tour is drawn over the app, at the PortalHost; the wrapper is a box round what it holds.
  TutorialOverlay: nothingInPlace,
  TutorialTarget: asItHolds,
  UiProvider: asItHolds,
  // The web's button sits in a block of its own, as the drop area does.
  UploadButton: [...line, ...['outline', 'ghost', 'dropzone'].map((variant): Row => [{ variant }, 'line'])],
  UploadProgress: [[{ progress: null }, 'line'], [{ progress: { stage: 'sending' } }, 'line']],
  UsableModal: nothingInPlace,
  UserAvatar: shares,
  UserMenu: line,
  MediaStage: line,
  StageEmbed: line,
  StageImage: line,
  StageVideo: line,
  VideoEmbed: line,
  VirtualGrid: line,
  VirtualList: line,
  VisuallyHidden: [[{ children: 'Mesa 4' }, 'shares'], [{ children: <Box /> }, 'shares']],
  WidthQuery: line,
  WorkflowStep: line,
};

/** Exports that look like a component and are no child of a form, with why. */
const NOT_A_CHILD: Record<string, string> = {
  ChartSpecError: 'the error a bad spec throws',
  DashboardContext: 'a React context: its Provider is seen through, as every provider is',
  FormContext: 'a React context: its Provider is seen through, as every provider is',
  TableFilterContext: 'a React context: its Provider is seen through, as every provider is',
};

type Exported = { entry: string; name: string; component: React.ElementType & { inlineLevel?: unknown } };

const isComponent = (value: unknown): value is Exported['component'] =>
  typeof value === 'function' || (typeof value === 'object' && value !== null && '$$typeof' in value);
/** `Box`, `QRCode`, `List.Item`: never a hook, a CONSTANT, or a helper. */
const isComponentName = (name: string): boolean => name === 'default' || /^[A-Z][A-Za-z]*[a-z]/.test(name);

/** The components of one module, and the ones they carry (`List.Item`). */
const componentsOf = (entry: string, module: object): Exported[] =>
  Object.entries(module)
    .filter(([name, value]) => isComponentName(name) && !(name in NOT_A_CHILD) && isComponent(value))
    .flatMap(([exported, value]) => {
      const name = exported === 'default' ? (entry.split('/').at(-1) as string) : exported;
      const parts = Object.entries(value as object).filter(([part, held]) => isComponentName(part) && isComponent(held));
      return [{ entry, name, component: value }, ...parts.map(([part, held]) => ({ entry, name: `${name}.${part}`, component: held }))];
    });

const modules = import.meta.glob<object>('/src/**/*.native.ts');

/** Every component of the native entries. A module is loaded once, however often this is asked. */
async function exportedComponents(): Promise<Exported[]> {
  const loaded = Object.entries(entries).map(async ([entry, file]) => {
    const load = modules[`/${file}`];
    if (!load) throw new Error(`${entry}: ${file} is not among the native modules this test can load`);
    return componentsOf(entry, await load());
  });
  return (await Promise.all(loaded)).flat();
}

describe('the line each native component takes in an inline Form', { timeout: 60_000 }, () => {
  it('is said by every component the native entries export, none left to a guess', async () => {
    const silent = (await exportedComponents()).filter(({ component }) => component.inlineLevel === undefined);
    expect(silent.map(({ entry, name }) => `${entry} ${name}`)).toEqual([]);
  });

  it('is written here for every one of them, and for nothing else', async () => {
    const names = (await exportedComponents()).map(({ name }) => name);
    expect([...new Set(names)].sort()).toEqual(Object.keys(WEB).sort());
  });

  it.each(Object.entries(WEB))('is the one the web gives: %s', async (name, rows) => {
    const found = (await exportedComponents()).filter((one) => one.name === name);
    expect(found).not.toHaveLength(0);
    for (const { component } of found) {
      for (const [props, expected] of rows) {
        expect([props, lineOf(React.createElement(component, props))]).toEqual([props, expected]);
      }
    }
  });
});
