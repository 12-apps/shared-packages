import * as React from 'react';

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '../../components/data-display/Chart';
import { DataViewsBoard, DataViewsCopyProvider, DataViewsScopeTabs, DropIndicator } from '../../components/data-display/DataViews';
import { SheetContent, SheetFooter, SheetHeader, SheetOverlay } from '../../components/data-display/Sheet';
import { ToastContainer, ToastProvider } from '../../components/feedback/Toast';
import { Button } from '../../components/form/Button';
import { ColumnsMenu, SavedViewsMenu } from '../../components/layout/ContentToolbar';
import { Dashboard } from '../../components/layout/Dashboard';
import { SettingsSectionChips, SettingsStatusMarker } from '../../components/layout/SettingsLayout';
import { CardKebab } from '../../components/navigation/DropdownMenu';
import { Text } from '../../components/typography/Text';
import { PullRefresh } from '../../components/utility/PullRefresh';
import { LABELS, pullTracker, THRESHOLD } from '../../components/utility/PullRefresh/PullRefresh.fixtures';
import addGlyph from '../../icons/glyphs/Add';
import { GlyphIcon } from '../../icons/GlyphIcon';
import { PT_BR_DATA_VIEWS_COPY, PT_BR_SAVED_VIEWS_LABELS } from '../../pt-BR';

/** The parts only the web renderer exports, or whose stories need a browser. */
const none = (): void => undefined;
const sample = (render: () => React.ReactNode): { render: () => React.ReactNode } => ({ render });
const READING = [{ name: 'Entrada', value: 12, color: 'red' }];
const VIEW = { id: 'mine', name: 'Minha lista', shared: false, pinned: true, isDefault: false, isOwner: true };

export const AButton = sample(() => <Button onClick={none}>Salvar</Button>);
export const AKebab = sample(() => <CardKebab menuLabel="Mais" items={[{ id: 'edit', label: 'Editar', onClick: none }]} />);
export const AChartFrame = sample(() => (
  <ChartContainer height={100} responsive={false}>
    <span>Palavras</span>
  </ChartContainer>
));
export const ChartParts = sample(() => (
  <>
    <ChartLegendContent payload={READING} />
    <ChartTooltipContent active label="Segunda" payload={READING} />
    <ChartLegend />
    <ChartTooltip />
  </>
));
export const SomeColumns = sample(() => <ColumnsMenu columns={[{ id: 'name', label: 'Nome', visible: true }]} onToggle={none} />);
export const SomeViews = sample(() => (
  <SavedViewsMenu
    labels={PT_BR_SAVED_VIEWS_LABELS}
    views={[VIEW]}
    onApply={none}
    onSelectMain={none}
    onSaveCurrent={none}
    onEdit={none}
    onDelete={none}
    onSetDefault={none}
    onTogglePin={none}
    onToggleShare={none}
    onManageAll={none}
  />
));
export const SomeActions = sample(() => <Dashboard><Dashboard.Actions actions={[{ id: 'export', text: 'Exportar', icon: null, onClick: none }]} moreLabel="Mais" /></Dashboard>);
export const ABoard = sample(() => (
  <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
    <DataViewsScopeTabs scopes={[{ id: 'all', label: 'Todos' }]} value="all" onChange={none} testIdPrefix="scope" />
    <DataViewsBoard
      rows={[{ id: '1', kind: 'one' }]}
      board={{ groupBy: 'kind', groups: [{ value: 'one', label: 'Primeiro' }] }}
      getRowId={(row) => row.id}
      renderCard={(row) => <Text>{`Cartão ${row.id}`}</Text>}
      selectedIds={new Set()}
      cardScale={1}
    />
    <DropIndicator edge="before" />
  </DataViewsCopyProvider>
));
export const SomeChips = sample(() => (
  <SettingsSectionChips items={[{ id: 'one', label: 'Conta', href: '#one' }]} activeItemId="one" ariaLabel="Seções" linkComponent="a" testIdPrefix="chips" />
));
export const AMarker = sample(() => <SettingsStatusMarker status="attention" label="Falta algo" testId="marker" />);
export const SheetParts = sample(() => (
  <>
    <SheetOverlay open />
    <SheetHeader title="Detalhes" description="O que mudou" />
    <SheetContent><Text>Palavras na folha</Text></SheetContent>
    <SheetFooter><Text>Palavras no pé</Text></SheetFooter>
  </>
));
export const SomeToasts = sample(() => (
  <ToastProvider>
    <Text>Palavras da página</Text>
    <ToastContainer closeLabel="Fechar" />
  </ToastProvider>
));
export const APull = sample(() => (
  <PullRefresh refreshing={false} onRefresh={none} labels={LABELS} tracker={pullTracker()} thresholdPx={THRESHOLD} canStart={() => true}>
    <Text>Palavras que descem</Text>
  </PullRefresh>
));
export const AGlyph = sample(() => <GlyphIcon glyph={addGlyph} />);
