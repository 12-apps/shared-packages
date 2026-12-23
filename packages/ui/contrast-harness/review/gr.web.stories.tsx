/* eslint-disable */
// @ts-nocheck
import React from 'react';
import CssBaseline from '@mui/material/CssBaseline/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { muiThemeOptionsFrom } from '../provider/mui-bridge';
import { createUiTheme } from '../tokens/theme';
import { opts } from './themes';
import { shared, content, navigation, of, COLORS, ITEMS } from './gr-scenes';
import * as L from '../pt-BR';
import { fresh } from './new-scenes';
import { Calendar } from '../components/form/Calendar';
import { RegionMap } from '../components/data-display/RegionMap';
import { ScrollArea } from '../components/layout/ScrollArea';
import { NotificationStatusNotice } from '../components/feedback/NotificationStatusNotice';
import { Progress } from '../components/data-display/Progress';
import { Resizable } from '../components/layout/Resizable';
import { Button } from '../components/form/Button/Button';
import { Text } from '../components/typography/Text/Text';
import { Chip } from '../components/data-display/Chip/Chip';
import { Link, NavigationProvider } from '../components/navigation/Link';
import { Popover } from '../components/data-display/Popover';
import { DropdownMenu } from '../components/navigation/DropdownMenu';
import { Dialog, DialogContent, DialogActions } from '../components/feedback/Dialog';
import { Drawer, DrawerContent, DrawerHeader } from '../components/layout/Drawer';
import { StackedModal } from '../components/feedback/StackedModal';
import { UsableModal } from '../components/feedback/UsableModal';
import { Toast } from '../components/feedback/Toast';
import { SonnerProvider, Toaster, useSonner } from '../components/feedback/Sonner';
import { Banner } from '../components/data-display/Banner';
import { Alert } from '../components/data-display/Alert';
import { Card } from '../components/layout/Card/Card';
import { PickerSheet } from '../components/form/PickerSheet';
import { MapPreview } from '../components/data-display/MapPreview';
import { Lightbox } from '../components/data-display/Lightbox/Lightbox';
import { HoverCard } from '../components/data-display/HoverCard';
import { ContextMenu } from '../components/navigation/ContextMenu';
import { AlertDialog } from '../components/data-display/AlertDialog';
import { Modal, ModalContent } from '../components/feedback/Modal';
import { Sheet, SheetContent } from '../components/data-display/Sheet';
import { TutorialOverlay } from '../components/feedback/TutorialOverlay';
import { CommandPalette } from '../components/navigation/CommandPalette/CommandPalette';
import { NavigationMenu } from '../components/navigation/NavigationMenu';
import { Menubar } from '../components/form/Menubar/Menubar';
import { Tooltip } from '../components/data-display/Tooltip/Tooltip';
import { InteractiveTooltip } from '../components/data-display/InteractiveTooltip/InteractiveTooltip';
import { Command } from '../components/form/Command/Command';
import { Code } from '../components/typography/Code';
import { Carousel } from '../components/data-display/Carousel';
const noop = () => {};
const U = { web: true, Button, Text, Chip, Link, Popover, DropdownMenu, Dialog, DialogContent, DialogActions, Drawer, DrawerContent, DrawerHeader, StackedModal, UsableModal, Toast, SonnerProvider, Toaster, useSonner, Banner, Alert, Card, PickerSheet, MapPreview, Lightbox, MAPCOPY: L.PT_BR_MAP_PREVIEW_COPY, Carousel, CACOPY: L.PT_BR_CAROUSEL_COPY, LBCOPY: L.PT_BR_LIGHTBOX_COPY };
const { B, Mini } = content(U);
const CI = [{ id: 'h', type: 'header', label: 'Titulo' }, { id: 'a', label: 'Simples', shortcut: 'Ctrl A' }, ...COLORS.map((c) => ({ id: c, label: 'i-' + c, color: c })), { id: 'x', label: 'perigoso', dangerous: true }];
const Shot = () => <div style={{ padding: 24, width: 560 }}><Menubar ariaLabel="m" items={[]} color="primary" endContent={<><Button variant="outline" color="danger">Excluir</Button><Button variant="outline">Sair</Button></>} /><div style={{ padding: '30px 120px' }}><Tooltip open placement="bottom" title={<div style={{ padding: 6 }}><Button variant="outline" color="danger">Excluir</Button> <Button variant="outline">Sair</Button></div>}><span>dica</span></Tooltip></div></div>;
const Again = ({ children }) => { const [n, set] = React.useState(0); React.useEffect(() => set(1), []); return children(n); };
const DI = [...ITEMS, { id: 'n', label: 'no', component: <Button variant="outline">c-outline</Button> }, { id: 'k', label: 'no', component: <Button variant="outline" color="danger">c-danger</Button> }];
/** A Button that carries the caller's className or sx, with and without a colour in it. */
const OWN = { cls: { className: 'de-casa' }, 'cls-ink': { className: 'de-casa-ambar' }, sx: { sx: { mt: 1 } }, 'sx-list': { sx: [{ mt: 1 }] }, 'sx-fn': { sx: () => ({ marginTop: 8 }) }, 'sx-ink': { sx: { color: '#b45309' } }, 'sx-list-ink': { sx: [{ color: '#b45309' }] } };
const Own = () => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 4, maxWidth: 560 }}><style>{'button.de-casa-ambar{color:#b45309}'}</style>
  {Object.entries(OWN).flatMap(([k, p]) => ['outline', 'ghost'].flatMap((v) => [undefined, 'danger'].map((c) => <Button key={k + v + c} variant={v} color={c} {...p}>{[k, v[0], c ? 'dg' : 'df'].join('.')}</Button>)))}</div>;
const X = { ...shared(U), ...fresh({ Button, Text, Calendar, RegionMap, ScrollArea, NotificationStatusNotice, Progress, Resizable, RL: {} }), shot: () => <Shot />,
  ...of(['default', 'glass', 'minimal'], (v) => ['drop-' + v, () => <Again>{(n) => <DropdownMenu open variant={v} items={[...DI]} trigger={<button data-n={n}>menu</button>} maxHeight={1600} />}</Again>]),
  ...of([...['default', 'glass', 'minimal', 'elevated'], ...COLORS.map((c) => 'gradient:' + c)], (k) => { const [v, c] = k.split(':'); return ['cmd-' + k.replace(':', '-'), () => <Command open variant={v} color={c} items={[{ id: 'a', label: 'Um', description: 'Texto', shortcut: 'Ctrl A', category: 'Geral' }, { id: 'b', label: 'Dois', category: 'Geral' }]} showCategories showShortcuts showDescriptions maxHeight={1200}><B /></Command>]; }),
  code: () => <div>{['inline', 'block', 'highlight'].flatMap((v) => [false, true].map((n) => <div key={v + n} style={{ padding: 6 }}><Code variant={v} lineNumbers={n} copyable language="ts">{'const ' + v + ' = 1'}</Code></div>))}</div>,
  ...of(COLORS.flatMap((c) => ['default', 'gradient'].map((v) => c + ':' + v)), (k) => { const [c, v] = k.split(':'); return [`own-bar-${c}-${v}`, () => <Menubar ariaLabel="m" items={[]} color={c} variant={v} gradient={v === 'gradient'} endContent={<Own />} />]; }),
  ...of(['default', 'dark', 'light', 'glass'], (v) => ['own-tip-' + v, () => <div style={{ padding: 20 }}><Tooltip open variant={v} placement="bottom" title={<Own />}><span>tip</span></Tooltip></div>]),
  ...of(['default', 'dark', 'light', 'glass'], (v) => ['own-itip-' + v, () => <div style={{ padding: 20 }}><InteractiveTooltip open variant={v} placement="bottom" hoverContent={<Own />} pinnedContent={<Own />}><span>tip</span></InteractiveTooltip></div>]),
  'own-page': () => <Own />,
  ...of(['default', 'glass', 'detailed', 'minimal'], (v) => ['hov-' + v, () => <HoverCard variant={v} loadingText="Carregando" title="Titulo" description="Descricao" enterDelay={0} exitDelay={100000} maxWidth={520} trigger={<button data-open="hover">abrir</button>}><B /></HoverCard>]),
  ...of(['default', 'glass', 'dark'], (v) => ['ctx-' + v, () => <ContextMenu variant={v} items={CI}><div data-open="context">area</div></ContextMenu>]),
  ...of(['default', 'destructive', 'glass'], (v) => ['adlg-' + v, () => <AlertDialog open variant={v} title="Titulo" description={<B />} cancelText="Cancelar" confirmText="Confirmar" closeLabel="Fechar" onCancel={noop} onConfirm={noop} />]),
  ...of(['center', 'top', 'bottom', 'glass', 'gradient', 'glassgradient', 'glow', 'pulse'], (v) => ['modal-' + v, () => <Modal open variant={['top', 'bottom', 'glass'].includes(v) ? v : 'center'} glass={v === 'glassgradient'} gradient={v.endsWith('gradient')} glow={v === 'glow'} pulse={v === 'pulse'} onClose={noop}><ModalContent><B /></ModalContent></Modal>]),
  ...of([...['default', 'glass', 'elevated', 'minimal'], ...COLORS.map((c) => 'gradient:' + c)], (k) => { const [v, c] = k.split(':'); return ['sheet-' + k.replace(':', '-'), () => <Sheet open variant={v} color={c} title="Titulo" description="Descricao" showCloseButton closeLabel="Fechar" footer={<Mini />}><SheetContent><B /></SheetContent></Sheet>]; }),
  ...of(['tooltip', 'modal', 'highlight', 'spotlight'], (v) => ['tut-' + v, () => <><div id="alvo" style={{ margin: 300, width: 80 }}>alvo</div><TutorialOverlay active animated={false} allowSkip showProgress variant={v} copy={L.PT_BR_TUTORIAL_COPY} steps={[{ id: 'a', target: '#alvo', title: 'Titulo', content: 'Texto', action: { label: 'Fazer', onClick: noop } }, { id: 'b', target: '#alvo', title: 'Dois', content: 'Texto' }]} initialStep={0} /></>]),
  palette: () => <CommandPalette open onClose={noop} copy={L.PT_BR_COMMAND_PALETTE_COPY} commands={[{ id: 'a', label: 'Um', description: 'Texto', category: 'Geral', onSelect: noop, action: noop }, { id: 'b', label: 'Dois', category: 'Geral', action: noop, onSelect: noop }]} />,
  ...of(['primary', 'secondary', 'neutral'], (c) => ['nav-' + c, () => <NavigationMenu color={c} items={[{ id: 'a', label: 'Um', active: true, badge: 3 }, { id: 'b', label: 'Dois' }]} endContent={<B />} />]),
  ...of(COLORS.flatMap((c) => ['default', 'gradient'].map((v) => c + ':' + v)), (k) => { const [c, v] = k.split(':'); return [`bar-${c}-${v}`, () => <Menubar ariaLabel="m" items={[]} color={c} variant={v} gradient={v === 'gradient'} endContent={<B />} />]; }),
  ...of(['default', 'dark', 'light', 'glass'], (v) => ['tip-' + v, () => <div style={{ padding: 20 }}><Tooltip open variant={v} placement="bottom" title={<B />}><span>tip</span></Tooltip></div>]),
  ...of(['default', 'dark', 'light', 'glass'], (v) => ['itip-' + v, () => <div style={{ padding: 20 }}><InteractiveTooltip open variant={v} placement="bottom" hoverContent={<B />} pinnedContent={<B />}><span>tip</span></InteractiveTooltip></div>]) };
export default { title: 'review/grweb', parameters: { layout: 'fullscreen' } };
export const gr = { name: 'gr', args: { s: 'page', t: 'def' }, render: (_, { globals, args }) => { const Y = args.s === 'names' ? () => <pre data-names>{Object.keys(X).join(',')}</pre> : X[args.s];
  return <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme(opts(args.t, globals.theme === 'dark' ? 'dark' : 'light'))))}><CssBaseline /><NavigationProvider binding={navigation}><Y /></NavigationProvider><i data-done /></ThemeProvider>; } };
