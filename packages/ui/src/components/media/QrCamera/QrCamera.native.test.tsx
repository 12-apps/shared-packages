import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PRODUCT_CODE_FORMATS, SCAN_FORMATS } from './QrCamera.base';
import { QrCamera } from './QrCamera.native';

/**
 * THE NATIVE `QrCamera` (FUT-6993), with `expo-camera` mocked at its boundary.
 *
 * The mock's `CameraView` counts its mounts and unmounts: unmounting it is what
 * releases the camera on a device, so "the light goes out" is "the view
 * unmounted". `useCameraPermissions` answers from `device`, and its request
 * resolves to what `device.answer` says the person chose.
 */
interface Permission {
  granted: boolean;
  canAskAgain: boolean;
}

interface ViewProps {
  testID?: string;
  facing?: string;
  barcodeScannerSettings?: { barcodeTypes: string[] };
  onBarcodeScanned?: (result: { data: string; type: string }) => void;
  onCameraReady?: () => void;
  onMountError?: (error: { message: string }) => void;
}

const device = vi.hoisted(() => ({
  permission: null as Permission | null,
  answer: { granted: true, canAskAgain: true } as Permission,
  requests: 0,
  mounts: 0,
  unmounts: 0,
  view: null as ViewProps | null,
  /** While set, a permission request waits on it: an answer still pending. */
  hold: null as Promise<void> | null,
}));

vi.mock('expo-camera', async () => {
  const react = await import('react');
  return {
    useCameraPermissions: () => {
      const [permission, setPermission] = react.useState<Permission | null>(device.permission);
      const request = react.useCallback(async () => {
        device.requests += 1;
        if (device.hold) await device.hold;
        setPermission(device.answer);
        return device.answer;
      }, []);
      return [permission, request];
    },
    CameraView: (props: ViewProps) => {
      react.useEffect(() => {
        device.mounts += 1;
        return () => {
          device.unmounts += 1;
        };
      }, []);
      device.view = props;
      return react.createElement('div', { 'data-testid': props.testID });
    },
  };
});

beforeEach(() => {
  device.permission = { granted: true, canAskAgain: true };
  device.answer = { granted: true, canAskAgain: true };
  device.requests = 0;
  device.mounts = 0;
  device.unmounts = 0;
  device.view = null;
  device.hold = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * What the device says about the permission, for one case: what it holds now,
 * and what the person answers when asked. Through a function, like
 * `installNative` in the decode tests: `beforeEach` resets both.
 */
function givenPermission(permission: Permission, answer: Permission = device.answer): void {
  Object.assign(device, { permission, answer });
}

/** Holds the next permission answer back until the returned function is called. */
function holdAnswer(): () => void {
  const gate = { open: (): void => undefined };
  const hold = new Promise<void>((resolve) => {
    Object.assign(gate, { open: resolve });
  });
  Object.assign(device, { hold });
  return () => gate.open();
}

/** The camera view as last rendered; throws when none is mounted. */
function view(): ViewProps {
  if (!device.view) throw new Error('no camera view rendered');
  return device.view;
}

describe('QrCamera (native): the permission', () => {
  it('asks once when it was never asked, and opens the back camera on a grant', async () => {
    givenPermission({ granted: false, canAskAgain: true });
    render(<QrCamera active onRead={() => undefined} dataTestId="cam" />);
    await waitFor(() => expect(device.mounts).toBe(1));
    expect(device.requests).toBe(1);
    expect(view().facing).toBe('back');
    expect(view().barcodeScannerSettings).toEqual({ barcodeTypes: ['qr'] });
  });

  it('reports a refused prompt as `denied` and never opens the camera', async () => {
    givenPermission({ granted: false, canAskAgain: true }, { granted: false, canAskAgain: true });
    const onFault = vi.fn();
    render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('denied'));
    expect(device.requests).toBe(1);
    expect(device.mounts).toBe(0);
  });

  it('reports `denied` without a prompt when the platform will not ask again', async () => {
    givenPermission({ granted: false, canAskAgain: false });
    const onFault = vi.fn();
    render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('denied'));
    expect(device.requests).toBe(0);
    expect(device.mounts).toBe(0);
  });

  it('clears `denied` when `active` goes false, then asks again and reports a second refusal', async () => {
    givenPermission({ granted: false, canAskAgain: true }, { granted: false, canAskAgain: true });
    const onFault = vi.fn();
    const shown = render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(onFault).toHaveBeenCalledTimes(1));
    shown.rerender(<QrCamera active={false} onRead={() => undefined} onFault={onFault} />);
    shown.rerender(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(onFault).toHaveBeenCalledTimes(2));
    expect(onFault).toHaveBeenLastCalledWith('denied');
    expect(device.mounts).toBe(0);
  });

  it('drops a refusal that lands after `active` went false', async () => {
    givenPermission({ granted: false, canAskAgain: true }, { granted: false, canAskAgain: true });
    const release = holdAnswer();
    const onFault = vi.fn();
    const shown = render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(device.requests).toBe(1));
    shown.rerender(<QrCamera active={false} onRead={() => undefined} onFault={onFault} />);
    await act(async () => {
      release();
      await Promise.resolve();
    });
    expect(onFault).not.toHaveBeenCalled();
  });

  it('does not touch the camera or the permission while inactive', () => {
    givenPermission({ granted: false, canAskAgain: true });
    render(<QrCamera active={false} onRead={() => undefined} />);
    expect(device.requests).toBe(0);
    expect(device.mounts).toBe(0);
  });
});

describe('QrCamera (native): a read', () => {
  it('hands up the decoded text and keeps the camera on', async () => {
    const onRead = vi.fn();
    render(<QrCamera active onRead={onRead} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    act(() => view().onBarcodeScanned?.({ data: 'HELLO', type: 'qr' }));
    expect(onRead).toHaveBeenCalledWith('HELLO');
    expect(device.unmounts).toBe(0);
  });

  it('asks for the 1D types beside the QR when the host can act on them', async () => {
    render(<QrCamera active formats={PRODUCT_CODE_FORMATS} onRead={() => undefined} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    expect(view().barcodeScannerSettings).toEqual({ barcodeTypes: ['qr', 'ean13', 'ean8', 'upc_a', 'upc_e'] });
  });

  it('asks for Code 128 as expo-camera spells it', async () => {
    render(<QrCamera active formats={['code_128']} onRead={() => undefined} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    expect(view().barcodeScannerSettings).toEqual({ barcodeTypes: ['code128'] });
  });

  it('maps every format a host may name to an expo-camera type', async () => {
    render(<QrCamera active formats={SCAN_FORMATS} onRead={() => undefined} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    expect(view().barcodeScannerSettings).toEqual({
      barcodeTypes: ['qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128'],
    });
  });

  it('turns the camera off after the first read with `once`', async () => {
    const onRead = vi.fn();
    render(<QrCamera active once onRead={onRead} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    act(() => view().onBarcodeScanned?.({ data: 'HELLO', type: 'qr' }));
    expect(onRead).toHaveBeenCalledWith('HELLO');
    await waitFor(() => expect(device.unmounts).toBe(1));
  });

  it('reads only the first of two scans that land before the camera unmounts, with `once`', async () => {
    const onRead = vi.fn();
    render(<QrCamera active once onRead={onRead} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    act(() => {
      view().onBarcodeScanned?.({ data: 'FIRST', type: 'qr' });
      view().onBarcodeScanned?.({ data: 'SECOND', type: 'qr' });
    });
    expect(onRead).toHaveBeenCalledTimes(1);
    expect(onRead).toHaveBeenCalledWith('FIRST');
    await waitFor(() => expect(device.unmounts).toBe(1));
  });

  it('reports live once the camera is ready', async () => {
    const onLive = vi.fn();
    render(<QrCamera active onRead={() => undefined} onLive={onLive} dataTestId="cam" />);
    await waitFor(() => expect(device.mounts).toBe(1));
    act(() => view().onCameraReady?.());
    await waitFor(() => expect(onLive).toHaveBeenCalledWith(true));
    expect(screen.getByTestId('cam-video')).toBeTruthy();
  });
});

describe('QrCamera (native): teardown', () => {
  it('releases the camera on unmount', async () => {
    const mounted = render(<QrCamera active onRead={() => undefined} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    mounted.unmount();
    expect(device.unmounts).toBe(1);
  });

  it('releases the camera when `active` goes false', async () => {
    const mounted = render(<QrCamera active onRead={() => undefined} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    mounted.rerender(<QrCamera active={false} onRead={() => undefined} />);
    await waitFor(() => expect(device.unmounts).toBe(1));
  });

  it('releases the camera and reports `failed` when it cannot start', async () => {
    const onFault = vi.fn();
    render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(device.mounts).toBe(1));
    act(() => view().onMountError?.({ message: 'Camera could not be started' }));
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('failed'));
    expect(device.unmounts).toBe(1);
  });
});

/** The overlay children are drawn over the preview, whatever the camera does. */
describe('QrCamera (native): overlay', () => {
  it('draws its children', () => {
    render(
      <QrCamera active={false} onRead={() => undefined}>
        {React.createElement('span', null, 'Close')}
      </QrCamera>,
    );
    expect(screen.getByText('Close')).toBeTruthy();
  });
});
