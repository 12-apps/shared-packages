/**
 * PARTS THAT PAINT THE GROUND THEY STAND ON (FUT-8028), web build: in a clickable gradient Card every word and glyph
 * such a part draws reads on that ground as well as the ink it was typed in, or as well as the theme asks.
 */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  PT_BR_ADDRESS_AUTOCOMPLETE_COPY,
  PT_BR_CATEGORY_SELECT_COPY,
  PT_BR_DATA_GRID_COPY,
  PT_BR_DATA_VIEWS_COPY,
  PT_BR_PASSWORD_STRENGTH_COPY,
  PT_BR_PHONE_INPUT_COPY,
  PT_BR_TABLE_FILTER_COPY,
  PT_BR_TUTORIAL_COPY,
} from '../../../../pt-BR';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { UiProvider } from '../../../../provider/UiProvider';
import { REGION_MAP_CENTER, REGION_MAP_COPY, REGION_MAP_WITH_EXCLUSIONS } from '../../../data-display/RegionMap/RegionMap.fixtures';
import * as AvatarParts from '../../../data-display/Avatar';
import * as DataGridParts from '../../../data-display/DataGrid';
import * as RegionMapParts from '../../../data-display/RegionMap';
import { DataViewsCopyProvider } from '../../../data-display/DataViews/data-views-copy-context';
import { QuickChip } from '../../../data-display/DataViews/data-views-quick-chip';
import { CollapsedSearch } from '../../../data-display/DataViews/data-views-search';
import * as TableParts from '../../../data-display/Table';
import * as StatCardParts from '../../../data-display/StatCard';
import * as CategorySelectParts from '../../../form/CategorySelect';
import * as MenubarParts from '../../../form/Menubar';
import * as NativeSelectParts from '../../../form/NativeSelect';
import * as PasswordStrengthParts from '../../../form/PasswordStrength';
import * as PhoneInputParts from '../../../form/PhoneInput';
import * as TextareaParts from '../../../form/Textarea';
import * as ToggleGroupParts from '../../../form/ToggleGroup';
import { SettingsSectionHeader } from '../../../layout/SettingsLayout/SettingsSectionHeader';
import * as SettingsLayoutParts from '../../../layout/SettingsLayout';
import * as TableFilterParts from '../../../layout/TableFilter';
import * as TutorialParts from '../../../feedback/TutorialOverlay';
import * as BlockquoteParts from '../../../typography/Blockquote';
import * as CodeParts from '../../../typography/Code';
import { Card } from '..';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';
import { AddressTextField } from '../../../form/AddressAutocomplete/AddressTextField';
import { PillTrigger, StackedTrigger } from '../../ContentToolbar/MultiSelectTriggers';
import { PullRefreshIndicator } from '../../../utility/PullRefresh/PullRefreshIndicator';
import { paperHover } from '../../../../tokens/paper-hover';
import { binding, inkOf, seenUnder, THEMES } from './own-ground-marks.suite';

type Any = React.ComponentType<Record<string, unknown>>;
type PartName =
  | 'Avatar' | 'Blockquote' | 'CategorySelect' | 'Code' | 'DataGrid' | 'Menubar' | 'NativeSelect' | 'PasswordStrength'
  | 'TutorialOverlay' | 'PhoneInput' | 'RegionMap' | 'SettingsSectionChips' | 'StatCard' | 'Table' | 'TableFilter' | 'Textarea' | 'ToggleGroup';
const parts = { ...TutorialParts, ...AvatarParts, ...DataGridParts, ...RegionMapParts, ...StatCardParts, ...TableParts, ...CategorySelectParts, ...MenubarParts, ...NativeSelectParts, ...PasswordStrengthParts, ...PhoneInputParts, ...TextareaParts, ...ToggleGroupParts, ...SettingsLayoutParts, ...TableFilterParts, ...BlockquoteParts, ...CodeParts } as unknown as Record<PartName, Any>;
const {
  Avatar, Blockquote, CategorySelect, Code, DataGrid, Menubar, NativeSelect, PasswordStrength,
  PhoneInput, RegionMap, SettingsSectionChips, StatCard, Table, TableFilter, Textarea, ToggleGroup, TutorialOverlay,
} = parts;
const nothing = (): void => undefined;
const OPTIONS = [{ value: 'a', label: 'um' }, { value: 'b', label: 'dois' }];
const Filter = TableFilter as Any & Record<'Layout' | 'Main' | 'Panel', Any>;

const DRAWN: [string, () => React.ReactElement][] = [
  ['NativeSelect', () => <NativeSelect aria-label="lista" options={OPTIONS} value="a" onChange={nothing} />],
  ['StatCard', () => <StatCard label="vendas" value="10" hint="no mes" />],
  ['Menubar', () => <Menubar items={[{ id: 'a', label: 'arquivo' }]} logo={<b>casa</b>} />],
  ['Blockquote', () => <Blockquote variant="citation" author="autora" source="fonte">palavra</Blockquote>],
  ['PasswordStrength', () => <PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value="abc" showSuggestions />],
  ['PasswordStrength, circular', () => <PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value="abc" variant="circular" />],
  ['RegionMap', () => <RegionMap regions={REGION_MAP_WITH_EXCLUSIONS} center={REGION_MAP_CENTER} circles={[{ radiusMetres: 3000 }]} copy={REGION_MAP_COPY} onToggle={nothing} />],
  ['RegionMap, listed', () => <RegionMap regions={REGION_MAP_WITH_EXCLUSIONS} center={REGION_MAP_CENTER} copy={REGION_MAP_COPY} listMode="shown" onToggle={nothing} />],
  ['a stacked filter', () => <StackedTrigger label="forma" triggerLabel="todas" open={false} onOpen={nothing} />],
  ['a filter pill', () => <PillTrigger label="forma" triggerLabel="forma" selectedCount={0} clearLabel="limpar" open={false} onOpen={nothing} />],
  ['a filter pill, applied', () => <PillTrigger label="forma" triggerLabel="forma" selectedCount={2} onClear={nothing} clearLabel="limpar" open={false} onOpen={nothing} />],
  ['Code, block', () => <Code variant="block" language="ts" copyable lineNumbers>{'um\ndois'}</Code>],
  ['Code, inline', () => <Code>um</Code>],
  ['Code, highlight', () => <Code variant="highlight">um</Code>],
  ['DataGrid', () => <DataGrid emptyText="nada" copy={PT_BR_DATA_GRID_COPY} columns={[{ id: 'name', header: 'Nome', sortable: true }]} data={[{ id: '1', name: 'x' }]} rows={[{ id: '1', name: 'x' }]} />],
  ...(['default', 'glass', 'minimal'] as const).map((variant): [string, () => React.ReactElement] => [`Table, ${variant}, sticky head`, () => <Table variant={variant} stickyHeader sortable sortConfig={{ key: 'name', direction: 'asc' }} onSortChange={nothing} columns={[{ key: 'name', label: 'Nome' }, { key: 'b', label: 'B', sortable: false }]} data={[{ id: '1', name: 'x', b: 'y' }]} />]),
  ...([true, false] as const).map((active): [string, () => React.ReactElement] => [`QuickChip, ${active ? 'on' : 'off'}`, () => <QuickChip quick={{ id: 'a', label: 'hoje', count: 2 } as unknown as React.ComponentProps<typeof QuickChip>['quick']} active={active} onToggle={nothing} testIdPrefix="q" />]),
  ['CollapsedSearch', () => <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}><CollapsedSearch active={false} onOpen={nothing} /></DataViewsCopyProvider>],
  ['TableFilter', () => <Filter open onOpenChange={nothing} hasActiveFilters copy={PT_BR_TABLE_FILTER_COPY}><Filter.Layout><Filter.Main>m</Filter.Main><Filter.Panel onClearAll={nothing}>f</Filter.Panel></Filter.Layout></Filter>],
  ['CategorySelect', () => <CategorySelect copy={PT_BR_CATEGORY_SELECT_COPY} mode="single" label="categoria" options={[{ id: 'a', name: 'um' }]} value={null} onChange={nothing} />],
  ['CategorySelect, chosen', () => <CategorySelect copy={PT_BR_CATEGORY_SELECT_COPY} mode="single" label="categoria" options={[{ id: 'a', name: 'um' }]} value="a" onChange={nothing} />],
  ['PhoneInput, glass', () => <PhoneInput copy={PT_BR_PHONE_INPUT_COPY} variant="glass" label="telefone" helper="ajuda" value="11999990000" onChange={nothing} />],
  ['AddressTextField, glass', () => <AddressTextField {...({ copy: PT_BR_ADDRESS_AUTOCOMPLETE_COPY, addressVariant: 'glass', label: 'rua', value: 'x', onChange: nothing } as unknown as React.ComponentProps<typeof AddressTextField>)} />],
  ['SettingsSectionChips', () => <SettingsSectionChips items={[{ id: 'a', label: 'um', href: '/a', status: 'attention' }, { id: 'b', label: 'dois', href: '/b' }]} activeItemId="b" ariaLabel="secoes" linkComponent="a" testIdPrefix="s" />],
  ['Avatar, loading', () => <Avatar loading fallback="JS" status="online" />],
  ['Textarea', () => <Textarea label="nota" value="texto" onChange={nothing} />],
  ['the narrow header of a settings section', () => <SettingsSectionHeader href="/" backLabel="voltar" title="conta" description="dados" breakpoint="md" linkComponent="a" testIdPrefix="s" />],
  ['Textarea, glass', () => <Textarea label="nota" value="texto" variant="glass" onChange={nothing} />],
  ...(['grouped', 'framed', 'segmented', 'fit'] as const).map((look): [string, () => React.ReactElement] => [`ToggleGroup, ${look}`, () => <ToggleGroup options={OPTIONS} value="a" look={look} onChange={nothing} />]),
  ['PullRefreshIndicator', () => <PullRefreshIndicator {...({ offsetTop: 0, zIndex: 1, distance: 60, refreshing: false, copy: {} } as unknown as React.ComponentProps<typeof PullRefreshIndicator>)} />],
];

const tour = (): React.ReactElement => (
  <><i id="alvo" /><TutorialOverlay active copy={PT_BR_TUTORIAL_COPY} initialStep={1} steps={['a', 'b', 'c'].map((id) => ({ id, target: '#alvo', title: 't', content: 'c' }))} /></>
);

/** Marks with no word in them, on a ground that is the page's again: the declaration to read, and where it is painted. */
const BARE: [string, () => React.ReactElement, string, 'backgroundColor' | 'borderTopColor' | 'background' | 'color'][] = [
  ['the dot of an Avatar', () => <Avatar variant="status" status="online" fallback="JS" />, '.MuiBadge-badge', 'backgroundColor'],
  ['the edge of a Textarea in error', () => <Textarea error label="nota" value="x" onChange={nothing} />, 'textarea', 'borderTopColor'],
  ['the bar of a TutorialOverlay', () => tour(), '.MuiLinearProgress-bar', 'background'],
  ['the title of a TutorialOverlay', () => tour(), '#tutorial-title-1', 'color'],
  ['the words of a TutorialOverlay', () => tour(), '#tutorial-content-1', 'color'],
  ['the edge of a TutorialOverlay', () => tour(), '[data-testid="tutorial-step-1"]', 'borderTopColor'],
  ['a dot of a TutorialOverlay', () => tour(), '[data-testid="tutorial-indicator-0"]', 'backgroundColor'],
];

const hasWord = (node: Element): boolean => Array.from(node.childNodes).some((child) => child.nodeType === 3 && Boolean(child.textContent?.trim()));
const isGlyph = (node: Element): boolean => node.tagName.toLowerCase() === 'svg' && !node.closest('[aria-disabled="true"], :disabled');
/** Every word, field and glyph a render draws, in document order. */
const drawnIn = (root: Element): Element[] => Array.from(root.querySelectorAll('*')).filter((node) => (hasWord(node) && !node.closest('svg, script, style')) || isGlyph(node) || ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName));
const worst = (ink: string, grounds: string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

/** Off a Card nothing writes the inherited ink here, so it is the page's own. */
const typedInk = (node: Element, ui: UiTheme): string => {
  const ink = inkOf(node);
  return ink === 'canvastext' ? ui.palette.text.primary : ink;
};
/** Each mark of a part, with the ink it is typed in off a Card, the one it is drawn in inside one, and its ground there. */
const readPart = (ui: UiTheme, draw: () => React.ReactElement): { name: string; glyph: boolean; typed: number; now: number }[] => {
  const place = (child: React.ReactNode): HTMLElement => render(<UiProvider theme={ui}><NavigationProvider binding={binding}>{child}</NavigationProvider></UiProvider>).container;
  const typed = drawnIn(place(<div data-part="">{draw()}</div>).querySelector('[data-part]') as Element);
  const card = place(<Card variant="gradient" interactive><div data-part="">{draw()}</div></Card>).querySelector('[data-part]') as Element;
  const drawn = drawnIn(card);
  expect(drawn.length).toBe(typed.length);
  expect(drawn.length).toBeGreaterThan(0);
  return drawn.map((node, at) => {
    const grounds = seenUnder(node, ui.palette.background.default);
    return { name: `${node.tagName} ${(node.textContent ?? '').slice(0, 18)}`, glyph: isGlyph(node), typed: worst(typedInk(typed[at] as Element, ui), grounds), now: worst(inkOf(node), grounds) };
  });
};

describe('parts with a ground of their own, in a clickable gradient Card', () => {
  afterEach(cleanup);

  describe.each(THEMES)('%s', (_theme, options) => {
    const ui = createUiTheme(options);
    it.each(DRAWN)('%s', (_part, draw) => {
      const low = readPart(ui, draw)
        .filter(({ glyph, typed, now }) => now < Math.min(glyph ? ui.contrast.nonText : ui.contrast.text, typed) - 0.02)
        .map(({ name, typed, now }) => `${name}: ${typed.toFixed(2)} -> ${now.toFixed(2)}`);
      expect(low.join('; ')).toBe('');
    });

    it.each(BARE)('%s is the one the page draws', (_mark, draw, at, side) => {
      const painted = (child: React.ReactNode): string => {
        render(<UiProvider theme={ui}>{child}</UiProvider>);
        const seen = getComputedStyle(document.querySelector(at) as Element)[side];
        cleanup();
        return seen;
      };
      const typed = painted(draw());
      expect(typed).not.toBe('');
      expect(painted(<Card variant="gradient" interactive>{draw()}</Card>)).toBe(typed);
    });

    it('the spinner of an Avatar reads on the veil it is laid on', () => {
      const spun = (child: React.ReactNode): Element => render(<UiProvider theme={ui}>{child}</UiProvider>).container.querySelector('.loading-spinner') as Element;
      const typed = getComputedStyle(spun(<Avatar loading fallback="JS" />)).borderTopColor;
      const inCard = spun(<Card variant="gradient" interactive><Avatar loading fallback="JS" /></Card>);
      const grounds = seenUnder(inCard, ui.palette.background.default);
      const now = worst(getComputedStyle(inCard).borderTopColor, grounds);
      expect(now).toBeGreaterThanOrEqual(Math.min(ui.contrast.nonText, worst(typed, grounds)) - 0.02);
    });

    it.each([
      ['a filter pill', () => <PillTrigger label="forma" triggerLabel="forma" selectedCount={0} clearLabel="limpar" open={false} onOpen={nothing} />],
      ['a collapsed search', () => <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}><CollapsedSearch active={false} onOpen={nothing} /></DataViewsCopyProvider>],
    ])('%s keeps its paper while hovered', (_part, draw) => {
      render(<UiProvider theme={ui}><Card variant="gradient" interactive>{draw()}</Card></UiProvider>);
      const button = document.querySelector('button') as Element;
      const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[];
      const hovered = rules.filter(({ selectorText = '', style }) => selectorText.includes(':hover') && style.getPropertyValue('background-color') && button.matches(selectorText.replaceAll(':hover', '')));
      expect(hovered.at(-1)?.style.getPropertyValue('background-color')).toBe(paperHover(ui));
      expect(exactSeen(getComputedStyle(button).color, paperHover(ui))).toBeGreaterThanOrEqual(ui.contrast.text);
    });
  });
});
