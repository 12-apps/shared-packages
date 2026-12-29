import { Button } from '@12-apps/ui/form/Button';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { BreakAfter } from '@12-apps/ui/typography/BreakAfter';
import { InlineText } from '@12-apps/ui/typography/InlineText';
import { KeepTogether } from '@12-apps/ui/typography/KeepTogether';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { SocialLoginSection, UserAvatarSection } from './AccountSections';
import { AlertDialogSection } from './AlertDialogSection';
import { AppHeaderSection } from './AppHeaderSection';
import { AuthSessionSection } from './AuthSessionSection';
import { CalendarSection } from './CalendarSections';
import { CardKitSection } from './CardKitSection';
import { CardTerminalSection } from './CardTerminalSection';
import { CategorySelectSection } from './CategorySelectSection';
import { CepFieldSection } from './CepFieldSection';
import { ChartRoundSection } from './ChartRoundSections';
import { ChartSection } from './ChartSections';
import { AvatarSection, BadgeSection, ChipSection, LazyImageSection, ProgressSection, SkeletonSection } from './DataSections';
import { CommandSection } from './CommandSection';
import { DataGridSection } from './DataGridSection';
import { DayRulerSection } from './DayRulerSection';
import { DateRangePickerSection } from './DateRangePickerSection';
import { OverlayFocusSection } from './FocusSections';
import { CodeEditorSection } from './CodeEditorSections';
import { FormSection, InputSection, SelectSection, SliderSection, TextareaSection, ToggleSection } from './FormSections';
import { ElementBoxesSection } from './ElementBoxesSection';
import { HoverCardSection, InteractiveTooltipSection } from './HoverCardSections';
import { HtmlFrameSection } from './HtmlFrameSection';
import { LayoutPiecesSection } from './LayoutPiecesSections';
import { ListPaneSection } from './ListPaneSection';
import { MapPreviewSection } from './MapPreviewSection';
import { ContextMenuSection, MenubarSection } from './MenuSections';
import { MotionSections } from './MotionSections';
import { NavigationMenuSection } from './NavigationMenuSection';
import { SectionOnboardingSection, StepSections } from './OnboardingSections';
import { PasswordStrengthSection } from './PasswordStrengthSection';
import { PhoneInputSection } from './PhoneInputSection';
import { PickerSheetSection } from './PickerSheetSection';
import { PortableEntriesSection } from './PortableEntriesSection';
import { PullRefreshSection } from './PullRefreshSection';
import { PwaSection } from './PwaSection';
import { RecordSections } from './RecordSections';
import { RegionMapSection } from './RegionMapSection';
import { ResizeAndScrollSection } from './ResizeAndScrollSection';
import { RichTextEditorSection } from './RichTextEditorSection';
import { Section } from './Section';
import { SectionNavSection } from './SectionNavSection';
import { SequenceResolverSection } from './SequenceResolverSection';
import { SettingsSection } from './SettingsSection';
import { ShareBarSection } from './ShareBarSection';
import { SheetSection } from './SheetSection';
import { SidebarSection } from './SidebarSection';
import { CollapsibleSection, HeaderButtonSection, SeparatorSection } from './SmallPieceSections';
import {
  DashboardSection,
  DrawerSection,
  ModalSection,
  PopoverSection,
  StackedModalSection,
  TooltipSection,
  TopLayerSection,
  UsableModalSection,
} from './OverlaySections';
import { ContentToolbarLeadingSection, ContentToolbarSection, MultiSelectSection } from './ContentToolbarSections';
import { CardSection, DialogSection } from './SurfaceSections';
import { DrawingSection, HeatMapSection, StatCardSection } from './FigureSections';
import { ScheduleDragSection } from './ScheduleDragSection';
import { ScheduleGridSection } from './ScheduleSections';
import { TenderSplitSection } from './TenderSplitSection';
import { TimelineSection } from './TimelineSections';
import { TimingDiagramSection } from './TimingSections';
import {
  AlertSection,
  AsyncStateSection,
  EmptySection,
  ErrorSection,
  LoadingSection,
  NotificationStatusNoticeSection,
} from './StateSections';
import { TableSection } from './TableSection';
import { TableFilterSection } from './TableFilterSection';
import { SonnerSection, ToastSection } from './ToastSections';
import {
  BlockquoteSection,
  CodeSection,
  HeadingSection,
  LayoutSection as SpacingSection,
  ParagraphSection,
} from './TypographySections';
import { UploadSection } from './UploadSection';
import { VirtualListSection } from './VirtualListSection';

const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'] as const;

function TextSection(): React.JSX.Element {
  return (
    <Section title="Text" testID="section-text">
      <Text testID="text-body">Corpo do texto, tamanho md.</Text>
      <Text testID="text-break-after">
        <BreakAfter text="webhook.charge.refunded" after="." />
      </Text>
      <Text color="danger" size="lg" testID="text-around">
        Fora <InlineText weight="semibold" testID="text-inline">dentro</InlineText>
      </Text>
      <Text testID="text-keep-together">
        Entregue por Ana Beatriz de <KeepTogether>Albuquerque-Montenegro · ENTREGADORA RESPONSÁVEL</KeepTogether>
      </Text>
      {SIZES.map((size) => (
        <Text key={size} size={size} testID={`text-size-${size}`}>
          Tamanho {size}
        </Text>
      ))}
      <Text variant="heading" testID="text-heading">
        Um título
      </Text>
      <Text variant="caption" testID="text-caption">
        Uma legenda
      </Text>
      <Text variant="code" testID="text-code">
        const x = 1;
      </Text>
      {COLORS.map((color) => (
        <Text key={color} color={color} testID={`text-color-${color}`}>
          Cor {color}
        </Text>
      ))}
      <Text italic underline strikethrough testID="text-decorated">
        Itálico, sublinhado e riscado
      </Text>
    </Section>
  );
}

function ButtonSection({ onCount, presses }: { onCount: () => void; presses: number }): React.JSX.Element {
  return (
    <Section title="Button" testID="section-button">
      <Stack direction="row" gap={1} wrap>
        {VARIANTS.map((variant) => (
          <Button key={variant} variant={variant} testID={`button-variant-${variant}`}>
            {variant}
          </Button>
        ))}
      </Stack>
      <Stack direction="row" gap={1} wrap align="center">
        {SIZES.map((size) => (
          <Button key={size} size={size} testID={`button-size-${size}`}>
            {size}
          </Button>
        ))}
      </Stack>
      <Stack direction="row" gap={1} wrap>
        {COLORS.map((color) => (
          <Button key={color} color={color} testID={`button-color-${color}`}>
            {color}
          </Button>
        ))}
      </Stack>
      <Stack direction="row" gap={1} wrap align="center">
        <Button icon={<Icon name="Add" color="inherit" size="sm" />} testID="button-icon-left">
          Novo
        </Button>
        <Button icon={<Icon name="ArrowForward" color="inherit" size="sm" />} iconPosition="right" testID="button-icon-right">
          Avançar
        </Button>
        <Button icon={<Icon name="Close" color="inherit" size="sm" />} testID="button-icon-only" />
        <Button loading testID="button-loading">
          Salvando
        </Button>
        {/* Wired to the counter on purpose: a disabled button that fired would be visible. */}
        <Button disabled onClick={onCount} testID="button-disabled">
          Indisponível
        </Button>
        <Button glow testID="button-glow">
          Brilho
        </Button>
        <Button pulse testID="button-pulse">
          Pulso
        </Button>
      </Stack>
      <Stack direction="row" gap={1} align="center">
        <Button onClick={onCount} testID="button-counter">
          Contar
        </Button>
        <Text testID="button-counter-value">{`Cliques: ${presses}`}</Text>
      </Stack>
    </Section>
  );
}

function LayoutSection(): React.JSX.Element {
  return (
    <Section title="Box and Stack" testID="section-layout">
      <Box p={2} bg="paper" bordered radius="md" testID="box-bordered">
        <Text>Uma caixa com padding de duas unidades e borda.</Text>
      </Box>
      <Stack direction="row" gap={2} align="center" testID="stack-row">
        <Box p={1} bg="primary" radius="sm" testID="stack-cell-1">
          <Text color="primary" ink="onFill">1</Text>
        </Box>
        <Box p={2} bg="success" radius="sm" testID="stack-cell-2">
          <Text color="success" ink="onFill">2</Text>
        </Box>
        <Box p={3} bg="info" radius="sm" testID="stack-cell-3">
          <Text color="info" ink="onFill">3</Text>
        </Box>
      </Stack>
      <Stack gap={1} divider={<Box height={1} bg="neutral" testID="stack-divider" />} testID="stack-divided">
        <Text>Primeiro</Text>
        <Text>Segundo</Text>
        <Text>Terceiro</Text>
      </Stack>
    </Section>
  );
}

function IconSection(): React.JSX.Element {
  return (
    <Section title="Icon" testID="section-icon">
      <Stack direction="row" gap={2} align="end">
        {SIZES.map((size) => (
          <Icon key={size} name="Search" size={size} testID={`icon-size-${size}`} />
        ))}
      </Stack>
      <Stack direction="row" gap={2}>
        {COLORS.map((color) => (
          <Icon key={color} name="CheckCircle" color={color} testID={`icon-color-${color}`} />
        ))}
      </Stack>
      <Icon name="Warning" label="Atenção" testID="icon-labelled" />
      {(['xs', 'md', 'xl'] as const).map((size) => (
        <Text key={size} size={size}>
          Toque em <Icon name="Home" size="text" testID={`icon-text-${size}`} /> para voltar
        </Text>
      ))}
    </Section>
  );
}

/** The static icon, then the moving one and the transitions: one line of the gallery, which is at its length limit. */
function IconAndMotionSections(): React.JSX.Element {
  return (
    <>
      <IconSection />
      <MotionSections />
    </>
  );
}

/** The week grid and the day ruler, at rest and under a finger. */
function ScheduleSections(): React.JSX.Element {
  return (
    <>
      <ScheduleGridSection />
      <ScheduleDragSection />
      <DayRulerSection />
    </>
  );
}

/** The data grid, the native menus and the table, kept in their gallery order. */
function GridAndMenuSections(): React.JSX.Element {
  return (
    <>
      <DataGridSection />
      <MenubarSection />
      <ContextMenuSection />
      <TableSection />
    </>
  );
}

/** Every ported component, every state a shared story exercises, one test id each. */
export function Gallery(): React.JSX.Element {
  const [presses, setPresses] = React.useState(0);
  const onCount = React.useCallback(() => setPresses((n) => n + 1), []);

  return (
    <Stack gap={3} testID="gallery">
      <TextSection />
      <LayoutPiecesSection />
      <SeparatorSection />
      <CollapsibleSection />
      <HeaderButtonSection />
      <ElementBoxesSection />
      <HtmlFrameSection />
      <ListPaneSection />
      <SettingsSection />
      <PortableEntriesSection />
      <AuthSessionSection />
      <CardTerminalSection />
      <TenderSplitSection />
      <RecordSections />
      <TableFilterSection />
      <HeadingSection />
      <ParagraphSection />
      <BlockquoteSection />
      <CodeSection />
      <ButtonSection onCount={onCount} presses={presses} />
      <LayoutSection />
      <SpacingSection />
      <AlertSection onCount={onCount} />
      <NotificationStatusNoticeSection />
      <LoadingSection />
      <ErrorSection onCount={onCount} />
      <EmptySection onCount={onCount} />
      <AsyncStateSection onCount={onCount} />
      <SectionOnboardingSection onCount={onCount} />
      <StepSections />
      <ToastSection />
      <SonnerSection />
      <IconAndMotionSections />
      <CardSection onCount={onCount} />
      <DialogSection />
      <ChipSection onCount={onCount} />
      <AvatarSection />
      <UserAvatarSection />
      <SocialLoginSection />
      <BadgeSection onCount={onCount} />
      <ProgressSection />
      <SkeletonSection />
      <LazyImageSection />
      <HeatMapSection />
      <DrawingSection />
      <StatCardSection />
      <ScheduleSections />
      <ChartSection />
      <ChartRoundSection />
      <ResizeAndScrollSection />
      <ShareBarSection />
      <RegionMapSection />
      <SidebarSection />
      <CommandSection />
      <NavigationMenuSection />
      <SectionNavSection />
      <VirtualListSection />
      <PullRefreshSection />
      <PwaSection />
      <GridAndMenuSections />
      <CardKitSection />
      <MapPreviewSection />
      <TimingDiagramSection />
      <TimelineSection />
      <FormFieldSections onCount={onCount} />
      <OverlaySections />
    </Stack>
  );
}

/** The form fields, from the plain input to the date range picker. */
function FormFieldSections({ onCount }: { onCount: () => void }): React.JSX.Element {
  return (
    <>
      <InputSection />
      <FormSection />
      <PasswordStrengthSection />
      <PhoneInputSection />
      <CepFieldSection />
      <TextareaSection />
      <CodeEditorSection />
      <RichTextEditorSection />
      <SelectSection />
      <CategorySelectSection />
      <PickerSheetSection />
      <ToggleSection onCount={onCount} />
      <SliderSection />
      <UploadSection />
      <CalendarSection />
      <DateRangePickerSection />
    </>
  );
}

/** The overlays and the dashboard frame; also the whole page at `?view=overlays`. */
export function OverlaySections(): React.JSX.Element {
  return (
    <>
      <DashboardSection />
      <ModalSection />
      {/* Its paper opens downwards, so it stands high on the page; at the window's foot the edge would push it up. */}
      <PopoverSection />
      <OverlayFocusSection />
      <StackedModalSection />
      <UsableModalSection />
      <SequenceResolverSection />
      <DrawerSection />
      <TopLayerSection />
      <AlertDialogSection />
      <TooltipSection />
      <HoverCardSection />
      <InteractiveTooltipSection />
      <MultiSelectSection />
      <ContentToolbarSection />
      <ContentToolbarLeadingSection />
      <SheetSection />
      <AppHeaderSection />
    </>
  );
}
