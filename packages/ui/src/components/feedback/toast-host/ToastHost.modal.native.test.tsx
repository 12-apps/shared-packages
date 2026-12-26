/** Toasts written in a modal of this library: drawn by the modal's own portal host, at the edge of the window, as on the web. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, type KeyboardEvent } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HOSTED_TOAST_LAYER, TOAST_LAYER } from './toast-host.layer.native';
import { TOAST_HOST } from './toast-host.metrics';
import { Sheet } from '../../data-display/Sheet/index.native';
import { Button } from '../../form/Button/index.native';
import { Drawer } from '../../layout/Drawer/index.native';
import { Text } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/index.native';
import { Dialog } from '../Dialog/index.native';
import { SonnerProvider, useSonner } from '../Sonner/index.native';
import { ToastContainer, ToastProvider, useToast } from '../Toast/index.native';

const noop = (): void => undefined;
const undo = vi.fn();

const RaisesToast = (): React.JSX.Element => {
  const { addToast } = useToast();
  return <Button onClick={() => void addToast({ message: 'Salvo', persistent: true, closeLabel: 'Fechar aviso', action: { label: 'Desfazer', onClick: undo } })}>Avisar</Button>;
};
const Toasts = (): React.JSX.Element => <ToastProvider><Text>Miolo</Text><RaisesToast /><ToastContainer position="bottom-right" /></ToastProvider>;
const RaisesSonner = (): React.JSX.Element => {
  const { info } = useSonner();
  return <Button onClick={() => void info('Salvo', { persistent: true, action: { label: 'Desfazer', onClick: undo } })}>Avisar</Button>;
};
const Sonners = (): React.JSX.Element => <SonnerProvider dismissLabel="Fechar aviso"><Text>Miolo</Text><RaisesSonner /></SonnerProvider>;

const LIBRARIES: Array<[string, () => React.JSX.Element, string]> = [
  ['a ToastContainer', Toasts, 'toast-container'],
  ['a SonnerProvider', Sonners, 'sonner'],
];
const inADialog = (children: React.ReactNode): React.JSX.Element => <Dialog open title="Item" onClose={noop}>{children}</Dialog>;
const MODALS: Array<[string, (children: React.ReactNode) => React.JSX.Element]> = [
  ['a Dialog', inADialog],
  ['a Sheet', (children) => <Sheet open title="Item">{children}</Sheet>],
  ['a Drawer', (children) => <Drawer open anchor="right" onClose={noop}>{children}</Drawer>],
];

const raise = (): void => void fireEvent.click(screen.getByRole('button', { name: 'Avisar' }));
const hostLayer = (): HTMLElement => screen.getByTestId('portal-host-layer');
const layerOf = (id: string): HTMLElement => screen.getByTestId(id).parentElement as HTMLElement;

afterEach(() => {
  undo.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ToastHost (native), in a modal', () => {
  describe.each(LIBRARIES)('the toasts of %s', (_library, Library, id) => {
    it.each(MODALS)('are drawn once, by the portal host of %s, over the whole of it', async (_name, around) => {
      render(around(<Library />));
      raise();
      await screen.findByText('Salvo');
      expect(screen.getAllByText('Salvo')).toHaveLength(1);
      expect(hostLayer().contains(layerOf(id))).toBe(true);
      expect(hostLayer().contains(screen.getByText('Miolo'))).toBe(false);
      const { position, top, right, bottom, left } = getComputedStyle(layerOf(id));
      expect([position, top, right, bottom, left]).toEqual(['absolute', '0px', '0px', '0px', '0px']);
    });

    it('answer their action', async () => {
      render(inADialog(<Library />));
      raise();
      fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
      expect(undo).toHaveBeenCalledTimes(1);
    });

    it('close by their button', async () => {
      render(inADialog(<Library />));
      raise();
      fireEvent.click(await screen.findByRole('button', { name: 'Fechar aviso' }));
      await waitFor(() => expect(screen.queryByText('Salvo')).toBeNull());
    });

    it('go with what raised them, and leave the modal open', async () => {
      const { rerender } = render(inADialog(<Library />));
      raise();
      await screen.findByText('Salvo');
      rerender(inADialog(<Text>Outro</Text>));
      await waitFor(() => expect(screen.queryByText('Salvo')).toBeNull());
      await waitFor(() => expect(screen.queryByTestId(id)).toBeNull());
      expect(screen.getByText('Outro')).toBeTruthy();
    });

    it('are drawn in their place in a PortalHost of the app, in a modal or not', async () => {
      const page = <PortalHost><Library /></PortalHost>;
      const { rerender } = render(page);
      const inPlace = async (): Promise<void> => {
        raise();
        await screen.findByText('Salvo');
        await waitFor(() => expect(screen.queryByTestId('portal-host-layer')).toBeNull());
        expect(Number(getComputedStyle(layerOf(id)).zIndex)).toBe(TOAST_HOST.zIndex);
      };
      await inPlace();
      rerender(inADialog(page));
      await inPlace();
    });
  });

  it('rise over the keyboard from there', async () => {
    vi.useFakeTimers();
    const heard: Partial<Record<string, (event: KeyboardEvent) => void>> = {};
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      const before = heard[name];
      heard[name] = (event) => { before?.(event); listener(event); };
      return { remove: noop } as unknown as ReturnType<typeof Keyboard.addListener>;
    });
    render(inADialog(<Toasts />));
    const layer = layerOf('toast-container');
    Object.defineProperty(layer, 'offsetHeight', { configurable: true, value: 800 });
    Object.defineProperty(layer, 'offsetWidth', { configurable: true, value: 390 });
    layer.getBoundingClientRect = () => new DOMRect(0, 0, 390, 800);
    act(() => heard.keyboardDidShow?.({ endCoordinates: { screenY: 500 } } as KeyboardEvent));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(getComputedStyle(screen.getByTestId('toast-container')).paddingBottom).toBe('316px');
    vi.useRealTimers();
  });

  it('have no elevation there, which on Android would put them over an open list', () => {
    // react-native-web drops `elevation`, so the style itself is read.
    expect(HOSTED_TOAST_LAYER.elevation).toBe(0);
    expect(TOAST_LAYER.elevation).toBe(24);
    expect(HOSTED_TOAST_LAYER.pointerEvents).toBe('box-none');
  });
});
