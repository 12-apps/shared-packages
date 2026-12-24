/**
 * EVERY WASH OF EVERY PART IS PAINTED FROM THE BRAND AS TYPED (FUT-8028).
 *
 * One row per source file that paints a wash, a tint or a held ground from a role. A theme with a
 * contrast of its own moves the role's solid fill, and the row turns red if the wash moves with it.
 * The wash is read from the CSS of the rendered part, or from the style function the part paints with.
 */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { alertVariantStyles, getColorFromTheme } from '../../components/data-display/Alert/Alert.styles';
import { AlertDialog } from '../../components/data-display/AlertDialog/AlertDialog';
import { Banner } from '../../components/data-display/Banner/Banner';
import { pinnedRowHoverTint, pinnedRowTint } from '../../components/data-display/DataGrid/DataGrid.pinned';
import { heatMapToneColors } from '../../components/data-display/HeatMap/heat-map-colors';
import { containerStyles } from '../../components/data-display/Carousel/Carousel.styles';
import { getVariantStyles } from '../../components/data-display/Chart/chart-internals';
import { panelSx } from '../../components/data-display/Sheet/Sheet.styles';
import { Timeline } from '../../components/data-display/Timeline/Timeline';
import { AddressOption } from '../../components/form/AddressAutocomplete/AddressOption';
import { bandColor } from '../../components/form/Calendar/Calendar.band';
import { chipSx, pinnedLabelSx, pinnedSx, rowSx, triggerSx } from '../../components/form/CategorySelect/CategorySelect.styles';
import { EditorToolbar } from '../../components/form/CodeEditor/CodeEditorToolbar';
import { PasswordStrength } from '../../components/form/PasswordStrength/PasswordStrength';
import { PhoneInput } from '../../components/form/PhoneInput/PhoneInput';
import { RichTextEditor } from '../../components/form/RichTextEditor/RichTextEditor';
import { TextareaRichEditor } from '../../components/form/Textarea/TextareaRichEditor';
import { UploadDropzone, UploadTrigger } from '../../components/form/UploadButton/UploadButton.parts';
import { SettingsLayout } from '../../components/layout/SettingsLayout/SettingsLayout';
import { openInk } from '../../components/layout/SettingsLayout/SettingsLayout.styles';
import { statusWordSurfaces } from '../../components/layout/SettingsLayout/SettingsStatusMarker';
import { NavigationMenu } from '../../components/navigation/NavigationMenu/NavigationMenu';
import { SectionNav } from '../../components/navigation/SectionNav/SectionNav';
import { installPromptStyles } from '../../components/utility/InstallPrompt/InstallPrompt.styles';
import { EN_US_SECTION_NAV_COPY } from '../../en-US.navigation';
import {
  PT_BR_CODE_EDITOR_COPY,
  PT_BR_PASSWORD_STRENGTH_COPY,
  PT_BR_PHONE_INPUT_COPY,
  PT_BR_RICH_EDITOR_TOOLBAR_COPY,
  PT_BR_UPLOAD_BUTTON_COPY,
} from '../../pt-BR';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { rgbaValues } from '../hold-contrast';
import { calculatedRole } from '../declared-role';
import { createUiTheme } from '../theme';

type Mode = 'light' | 'dark';
type Role = 'primary' | 'error' | 'warning' | 'info' | 'success';
type Shades = { main: string; light: string; dark: string };
type Declared = Shades & { declared: Shades };

const MODES: Mode[] = ['light', 'dark'];
/** Mid tones: no label reads at 7 on any of them, so the theme moves every one, in light and in dark. */
const MID = { primary: '#0E9F6E', danger: '#E5484D', warning: '#D97706', info: '#3B82F6', success: '#16A34A' };
const themeAt = (mode: Mode, primary = MID.primary): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 }, palette: { ...MID, primary } })));
const role = (theme: Theme, name: Role): Declared => theme.palette[name] as unknown as Declared;
const rgb = (colour: string): string => rgbaValues(colour).slice(0, 3).join();

it.each(MODES)('the theme moves every role these rows read, %s', (mode) => {
  const theme = themeAt(mode);
  const still = (['primary', 'error', 'warning', 'info', 'success'] as const).filter((name) => rgb(role(theme, name).main) === rgb(role(theme, name).declared.main));
  expect(still).toEqual([]);
});

type Selector = string | (() => Element | null);
/** The colours of the ground that the class of `selector`'s element paints in the state or the inner part `tail` names. */
const groundOf = (selector: Selector, tail: string): string[] => {
  const node = typeof selector === 'string' ? document.querySelector(selector) : selector();
  if (!node) throw new Error(`nothing matches ${String(selector)}`);
  const names = Array.from(node.classList).filter((name) => name.startsWith('css-')).map((name) => `.${name}${tail}`);
  const css = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText))
    .filter((rule) => rule.slice(0, rule.indexOf('{')).split(',').some((one) => names.includes(one.trim())))
    .at(-1) ?? '';
  const grounds: string[] = css.match(/background(?:-color|-image)?:[^;}]+/gu) ?? [];
  // The shorthand paints over whatever the same rule set before it.
  return grounds.slice(Math.max(0, grounds.map((ground) => ground.startsWith('background:')).lastIndexOf(true))).flatMap((ground) => ground.match(/rgba\([^)]+\)/gu) ?? []);
};

interface Row {
  part: ReactElement;
  /** Each wash: the element, the state or inner part, and which steps of the role it is painted from. */
  washes: [selector: Selector, tail: string, steps?: (keyof Shades)[]][];
  of?: Role;
  act?: () => void;
}

const icon = <svg />;
const none = (): undefined => undefined;
const drag = { onDragEnter: none, onDragLeave: none, onDragOver: none, onDrop: none };
const upload = { copy: PT_BR_UPLOAD_BUTTON_COPY, label: 'Enviar', disabled: false, onOpen: none, dataTestId: 'up' };
const strength = (value: string): ReactElement => <PasswordStrength copy={PT_BR_PASSWORD_STRENGTH_COPY} value={value} showRequirements />;

const RENDERED: [string, Row][] = [
  ['AlertDialog.tsx', { part: <AlertDialog open variant="destructive" title="Descartar?" confirmText="Sim" cancelText="Não" />, of: 'error', washes: [['.MuiDialog-root', ' .MuiDialog-paper', ['main', 'main']]] }],
  ['Banner.tsx', {
    part: <Banner title="Aviso" dismissLabel="Fechar" actions={[{ label: 'Ver', variant: 'secondary', onClick: none }]} data-testid="b" />,
    of: 'info',
    washes: [['[data-testid="b"]', ''], ['[data-testid="b-action"]', ':hover']],
  }],
  ['Banner.styles.ts', {
    part: <Banner title="Aviso" dismissible dismissLabel="Fechar" data-testid="b" />,
    of: 'info',
    washes: [['[data-testid="b"]', ' .banner-dismiss:hover'], ['[data-testid="b"]', ' .banner-icon::before']],
  }],
  ['TimelineRow.tsx', { part: <Timeline variant="detailed" items={[{ id: 'a', title: 'Pago', timestamp: '10:00', metadata: { Pedido: '1' } }]} />, washes: [['.MuiChip-root', '']] }],
  ['AddressOption.tsx', { part: <ul><AddressOption optionProps={{}} option="Rua A, Centro" index={0} /></ul>, washes: [['li > div', ':hover']] }],
  ['CodeEditorToolbar.tsx', {
    part: <EditorToolbar copy={PT_BR_CODE_EDITOR_COPY} language="json" readOnly={false} isWrapped={false} isCopied={false} isFullscreen={false} dataTestId="code" onFormat={none} onCopy={none} onWrapToggle={none} onFullscreenToggle={none} />,
    washes: [['[data-testid="code-language-badge"]', '']],
  }],
  ['PasswordStrength.tsx, a met requirement', { part: strength('abc'), of: 'success', washes: [[() => screen.getByTestId('check-icon').parentElement, '']] }],
  ['PasswordStrength.tsx, a weak password', { part: strength('a'), of: 'error', washes: [['.MuiChip-root', '']] }],
  ['PhoneInput.tsx', {
    part: <PhoneInput copy={PT_BR_PHONE_INPUT_COPY} />,
    act: () => fireEvent.click(screen.getByTestId('country-selector')),
    washes: [['[data-testid="country-selector"]', ':hover'], ['[data-testid="country-option-BR"]', ':hover', ['main', 'main']]],
  }],
  ['RichTextEditor.tsx', { part: <RichTextEditor value="<blockquote>Oi</blockquote>" onChange={none} data-testid="rte" />, washes: [['[contenteditable]', ' blockquote']] }],
  ['RichTextEditorToolbar.tsx', {
    part: <RichTextEditor value="<p><strong>Oi</strong></p>" onChange={none} />,
    act: () => {
      window.getSelection()?.selectAllChildren(document.querySelector('strong') as HTMLElement);
      fireEvent(document, new Event('selectionchange'));
    },
    washes: [['[data-testid="toolbar-bold"][aria-pressed="true"]', '']],
  }],
  ['TextareaRichEditor.tsx', {
    part: <TextareaRichEditor copy={PT_BR_RICH_EDITOR_TOOLBAR_COPY} />,
    act: () => fireEvent.keyUp(screen.getByRole('textbox')),
    washes: [['button', ''], ['button', '::before'], ['button', ':hover']],
  }],
  ['UploadButton.parts.tsx, the drop area', { part: <UploadDropzone {...upload} isDragOver drag={drag} />, washes: [['[data-testid="up"]', ''], ['[data-testid="up"]', ':hover']] }],
  ['UploadButton.parts.tsx, the ghost button', { part: <UploadTrigger {...upload} variant="ghost" isUploading={false} />, washes: [['[data-testid="up"]', ':hover']] }],
  ['SettingsLayout.items.tsx', {
    part: <SettingsLayout title="Ajustes" groups={[{ id: 'g', label: 'Loja', items: [{ id: 'a', label: 'Perfil', href: '#', icon }] }]} activeItemId="a" railBreakpoint={1024}><div /></SettingsLayout>,
    washes: [['.Mui-selected', '.Mui-selected'], ['.Mui-selected', '.Mui-selected:hover']],
  }],
  ['NavigationMenu.shell.tsx', {
    part: <NavigationMenu variant="vertical" items={[]} logo={<i data-testid="logo" />} collapsible onCollapseChange={none} />,
    washes: [
      [() => screen.getByTestId('logo').parentElement, '', ['main', 'dark']],
      [() => screen.getByTestId('logo').parentElement, '::before', ['light']],
      ['.MuiListItemButton-root', '', ['main', 'dark']],
    ],
  }],
  ['SectionNav.bar.tsx', {
    part: <SectionNav layout="bar" label="Seções" copy={EN_US_SECTION_NAV_COPY} destinations={[{ id: 'a', label: 'Um', icon, active: true, onSelect: none }, { id: 'b', label: 'Dois', icon, onSelect: none }]} />,
    washes: [['[data-lit="true"]', '[data-lit="true"] [data-slot-pill]']],
  }],
];

describe.each(MODES)('a rendered wash is the brand as typed, %s', (mode) => {
  // jsdom has neither: every format is on at the caret.
  beforeEach(() => {
    Object.assign(document, { queryCommandState: () => true, execCommand: () => true });
  });
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(document, 'queryCommandState');
    Reflect.deleteProperty(document, 'execCommand');
  });

  it.each(RENDERED)('%s', (_file, { part, washes, of = 'primary', act }) => {
    const theme = onAFill(themeAt(mode));
    render(<ThemeProvider theme={theme}>{part}</ThemeProvider>);
    act?.();
    const { declared } = role(theme, of);
    const painted = washes.map(([selector, tail]) => groundOf(selector, tail).map(rgb));
    expect(painted).toEqual(washes.map(([, , steps = ['main']]) => steps.map((step) => rgb(declared[step]))));
  });
});

/** `theme` with the shades of each of its roles stated by `pick`, and nothing left of how they were calculated. */
const restated = (theme: Theme, pick: (role: Declared) => Shades): Theme => {
  const roles = (['primary', 'error', 'warning', 'info', 'success'] as const).map((name) => {
    const { main, light, dark } = pick(role(theme, name));
    return [name, { ...theme.palette[name], main, light, dark, declared: undefined }];
  });
  return { ...theme, palette: { ...theme.palette, ...Object.fromEntries(roles) } } as Theme;
};
const nested = (styles: object, key: string): Record<string, unknown> => (styles as Record<string, Record<string, unknown>>)[key] ?? {};

const EFFECTS = { glow: false, pulse: false, glass: false, gradient: true };
const SHEET = {
  ...EFFECTS, variant: 'gradient', color: 'primary', position: 'bottom', size: 'md', elevation: 1, rounded: false, disabled: false, fullHeight: false,
  isDragging: false, isAnimating: false, isDraggableVariant: false, isVerticalSheet: true, currentHeight: null,
} as const;

/** Each file's grounds, and the inks it holds on them, as its style functions return them. */
const CALCULATED: [string, Record<string, (theme: Theme) => unknown>, Mode[]?][] = [
  ['Alert.styles.tsx', Object.fromEntries((['info', 'success', 'warning', 'danger'] as const).map((variant) => [variant, (theme: Theme) => alertVariantStyles(theme, variant, getColorFromTheme(theme, variant)).backgroundColor]))],
  ['DataGrid.pinned.tsx', { rest: pinnedRowTint, hover: pinnedRowHoverTint }, ['light']],
  ['heat-map-colors.ts', Object.fromEntries((['above', 'above-strong', 'below', 'below-strong'] as const).map((tone) => [tone, (theme: Theme) => heatMapToneColors(tone, theme).backgroundColor]))],
  ['Calendar.band.ts', { band: bandColor }],
  ['CategorySelect.styles.ts', {
    trigger: (theme) => triggerSx(theme, true, false).background,
    tray: (theme) => pinnedSx(theme).background,
    chip: (theme) => chipSx(theme).background,
    'chip remove, hovered': (theme) => nested(nested(chipSx(theme), '& button'), '&:hover').background,
    row: (theme) => rowSx(theme, true, false).background,
    'row, hovered': (theme) => nested(rowSx(theme, true, false), '&:hover').background,
  }],
  ['SettingsStatusMarker.tsx', { 'selected row': (theme) => statusWordSurfaces(theme)[2] }],
  ['InstallPrompt.styles.ts', { ground: (theme) => installPromptStyles(theme).backgroundColor }],
];
/** Grounds painted from a role's `light` or `dark`, which move on a filled surface only. */
const STEPPED: typeof CALCULATED = [
  ['Sheet.styles.ts', { gradient: (theme) => nested({ panel: panelSx({ ...SHEET, theme }) }, 'panel').background }],
  ['chart-internals.ts', { gradient: (theme) => nested({ card: getVariantStyles(theme, { ...EFFECTS, variant: 'gradient', color: 'primary', disabled: false }) }, 'card').background }],
  ['Carousel.styles.ts', { gradient: (theme) => containerStyles({ ...EFFECTS, theme, variant: 'gradient', color: 'primary', size: 'md', height: '1px', width: '1px' }).background }],
];
/** Every role as a filled surface hands it down: its `light` and `dark` moved, the typed ones kept as `declared`. */
const onAFill = (theme: Theme): Theme => {
  const roles = (['primary', 'error', 'warning', 'info', 'success'] as const).map((name) => {
    const { main, contrastText, light, dark } = theme.palette[name];
    return [name, calculatedRole(theme.palette[name], { main, contrastText, light: dark, dark: light })];
  });
  return { ...theme, palette: { ...theme.palette, ...Object.fromEntries(roles) } } as Theme;
};
/** An ink moves only when its ground nears it, so each mode has a brand whose move reaches every ink here. */
const INK_BRAND = { light: '#6366F1', dark: '#A112A1' };
const HELD: typeof CALCULATED = [
  ['CategorySelect.styles.ts, its inks', {
    trigger: (theme) => triggerSx(theme, true, false).color,
    tray: (theme) => pinnedLabelSx(theme).color,
    chip: (theme) => chipSx(theme).color,
  }],
  ['SettingsLayout.styles.ts', { ink: (theme) => openInk(theme, [0.12, 0.18]) }],
];

const expectTyped = (theme: Theme, parts: Record<string, (theme: Theme) => unknown>): void => {
  const read = (from: Theme) => Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, part(from)]));
  const typed = read(restated(theme, ({ declared }) => declared));
  const moved = read(restated(theme, (moved) => moved));
  expect(Object.keys(parts).filter((name) => typed[name] === moved[name])).toEqual([]);
  expect(read(theme)).toEqual(typed);
};

describe.each(CALCULATED)('%s', (_file, parts, modes = MODES) => {
  it.each(modes)('paints its grounds from the brand as typed, %s', (mode) => expectTyped(themeAt(mode), parts));
});
describe.each(STEPPED)('%s', (_file, parts) => {
  it.each(MODES)('paints its grounds from the steps as typed on a filled surface, %s', (mode) => expectTyped(onAFill(themeAt(mode)), parts));
});
describe.each(HELD)('%s', (_file, parts) => {
  it.each(MODES)('holds its inks on the wash of the brand as typed, %s', (mode) => expectTyped(themeAt(mode, INK_BRAND[mode]), parts));
});
