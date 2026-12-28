/** A notice in each modal of the library that has no portal host, itself opened from inside a `Dialog`, which has one. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { anchorAt, layOut, type LaidOut } from './__tests__/laid-out';
import { Lightbox } from '../components/data-display/Lightbox/index.native';
import { MapPreview, type MapPreviewProps } from '../components/data-display/MapPreview/index.native';
import { Popover } from '../components/data-display/Popover/index.native';
import { Dialog } from '../components/feedback/Dialog/index.native';
import { PickerSheet } from '../components/form/PickerSheet/index.native';
import { ContextMenu } from '../components/navigation/ContextMenu/index.native';
import { DropdownMenu } from '../components/navigation/DropdownMenu/index.native';
import { Text } from '../components/typography/Text/Text.native';
import { PT_BR_LIGHTBOX_COPY } from '../pt-BR';

const probe = vi.hoisted(() => ({ notice: (): unknown => null }));
// These three take no node of the caller's, so a part of each draws the notice.
vi.mock('../components/form/PickerSheet/PickerSheet.parts.native', async (original) => ({
  ...(await original<object>()),
  PickerSheetHead: () => probe.notice(),
}));
vi.mock('../components/data-display/Lightbox/LightboxControls.native', () => ({ LightboxControls: () => probe.notice() }));
vi.mock('../components/data-display/MapPreview/MapChrome.native', async (original) => {
  const actual = await original<{ MapChrome: React.FC<{ fullscreen: boolean }> }>();
  const MapChrome: React.FC<{ fullscreen: boolean }> = (props) =>
    React.createElement(React.Fragment, null, React.createElement(actual.MapChrome, props), props.fullscreen && (probe.notice() as React.ReactNode));
  return { ...actual, MapChrome };
});

const noop = (): void => undefined;
const Aviso = (): React.JSX.Element => <Popover nonModal open anchorEl={anchorAt(60, 200)}><Text>Aviso</Text></Popover>;
probe.notice = () => <Aviso />;

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

const COMPONENT = [{ id: 'row', label: '', component: <Aviso /> }];
const ICON = [{ id: 'row', label: 'Item', icon: <Aviso /> }];
const MAP_COPY: MapPreviewProps['copy'] = {
  zoomIn: 'Aproximar',
  zoomOut: 'Afastar',
  center: 'Centralizar',
  mapType: 'Tipo de mapa',
  fullscreen: 'Tela cheia',
  search: 'Buscar endereço',
  searchPlaceholder: 'Rua, número',
  viewDescription: () => 'Mapa',
  mapTypeNames: { roadmap: 'Ruas', satellite: 'Satélite', hybrid: 'Híbrido', terrain: 'Relevo' },
  coordinates: () => '',
  zoomLevel: () => '',
};
const click = (): void => void fireEvent.click(screen.getByText('Abrir'));
const rightClick = (): void => void fireEvent.contextMenu(screen.getByText('Abrir'), { clientX: 40, clientY: 100 });
const fullscreen = (): void => void fireEvent.click(screen.getByTestId('fullscreen-button'));

it.each<[string, React.JSX.Element, () => void, string]>([
  ['a DropdownMenu, as a row', <DropdownMenu key="m" items={COMPONENT} trigger="Abrir" />, click, 'dropdown-menu'],
  ['a DropdownMenu, as an icon', <DropdownMenu key="m" items={ICON} trigger="Abrir" />, click, 'dropdown-menu'],
  ['a ContextMenu', <ContextMenu key="m" items={ICON}><Text>Abrir</Text></ContextMenu>, rightClick, 'context-menu'],
  [
    'a PickerSheet',
    <PickerSheet key="m" open title="Categoria" items={[]} onPick={noop} onClose={noop} closeLabel="Fechar" searchLabel="Buscar" searchPlaceholder="Buscar" />,
    noop,
    'picker-sheet',
  ],
  ['a Lightbox', <Lightbox key="m" isOpen copy={PT_BR_LIGHTBOX_COPY} items={[{ src: 'https://x.test/a.jpg' }]} onClose={noop} />, noop, 'lightbox'],
  ['a MapPreview on the whole window', <MapPreview key="m" copy={MAP_COPY} center={{ lat: 10, lng: 20 }} animated={false} />, fullscreen, 'map-fullscreen'],
])('draws a notice written in %s inside it, not in the Dialog under it', async (_name, modal, open, testId) => {
  render(<Dialog open title="Item" onClose={noop}>{modal}</Dialog>);
  open();
  const inside = await screen.findByTestId(testId);
  await waitFor(() => expect(inside).toContainElement(screen.getByText('Aviso')));
});
