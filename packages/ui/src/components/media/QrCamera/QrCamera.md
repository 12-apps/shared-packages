# QrCamera

A camera preview that reads codes, on the web and on a device. It fills the box
it is given with the preview (cover), draws the aim frame and the veil around
it, and hands up each decoded text. It has no chrome and no words: a way out,
a title and the sentence for a fault are the host's, drawn as `children` over
the preview or around the pane.

```tsx
import { PRODUCT_CODE_FORMATS, QrCamera, type CameraFault } from '@12-apps/ui/media/QrCamera';

const [fault, setFault] = useState<CameraFault | null>(null);

<Box flex={1}>
  <QrCamera
    active={open}
    formats={PRODUCT_CODE_FORMATS}
    onRead={(text) => setRead(parseCode(text))}
    onFault={setFault}
    onLive={(live) => live && setFault(null)}
    dataTestId="scanner"
  >
    <CloseButton onPress={close} />
    {fault ? <FaultNotice fault={fault} onRetry={retry} /> : null}
  </QrCamera>
</Box>
```

The fault sentence is the host's, drawn as `children` over the pane: on a
fault there is no picture and no frame, only the `ground` colour, so a pane
with nothing over it reads as an empty black box.

## Props

| prop | type | default | |
|---|---|---|---|
| `active` | `boolean` | | The camera runs while `true`. |
| `formats` | `readonly ScanFormat[]` | `QR_ONLY` | `PRODUCT_CODE_FORMATS` adds EAN-13, EAN-8, UPC-A and UPC-E. `code_128` (a printed card or ticket strip) is in no preset: name it, e.g. `[...PRODUCT_CODE_FORMATS, 'code_128']`. |
| `onRead` | `(text: string) => void` | | Each decoded text. Untrusted: anyone can print a code. |
| `onFault` | `(fault: CameraFault) => void` | | Why there is no picture; the lens is already off. |
| `onLive` | `(live: boolean) => void` | | `true` once frames are read, `false` when the camera stops. |
| `once` | `boolean` | `false` | Stop after the first read, until `active` goes `false` and back. |
| `aimRatio` | `number` | | A square frame at this share of the pane's shorter side. Ignored for a 1D ask. |
| `found` | `boolean` | `false` | The frame fills with the palette's `wash` (`data-solid` on the web). |
| `palette` | `Partial<QrCameraPalette>` | black and white | `ground`, `aim`, `aimIdle`, `veil`, `wash`. |
| `children` | `ReactNode` | | Drawn over the preview, filling the pane. |
| `aimChildren` | `ReactNode` | | Hung inside the frame; while set, assistive tech reads the frame. |
| `dataTestId` | `string` | | On the pane; `<id>-video` on the preview and `<id>-reticle` on the frame. |

`QR_ONLY`, `PRODUCT_CODE_FORMATS`, `SCAN_FORMATS` (every format a host may
name), `needsOneDimensional` and `DEFAULT_QR_CAMERA_PALETTE` are exported
beside it.

## Reading

The camera keeps reading after a read: a code the host refuses (a Wi-Fi QR
held up by mistake) does not end the scan, and the same code still in shot is
handed over again on later frames. A host that acts once per code ignores the
repeats; a host that needs only one read passes `once`.

## Faults

The same five values on both renderers:

| fault | web | native |
|---|---|---|
| `unsupported` | an insecure origin (plain http) or no `getUserMedia`, asked before any prompt | not reported |
| `denied` | `NotAllowedError`, `SecurityError` | the prompt refused, or a permission the platform will not ask for again |
| `missing` | `NotFoundError`, `OverconstrainedError` | not reported |
| `busy` | `NotReadableError`, `AbortError` | not reported |
| `failed` | anything else, including a decoder that fails to load | the camera could not start (`onMountError`), or the permission request threw |

`onFault` reports a fault arriving, never one clearing. A host that shows a
fault clears it itself: when `onLive(true)` reports frames again, and when it
puts the camera away (`active` going `false`), which clears the fault inside
the component too. A retry is `active` going `false` and back to `true`: the
fault is gone, the frame is drawn again, and a fault met again is reported
again.

## The lens goes off on every exit

`active` going `false`, unmount, a fault, and a read with `once` all stop the
camera, so the device's camera light goes out. On the web every track of the
stream is stopped, including a stream that arrives after the pane closed or
after the decoder failed to load. On a device the `CameraView` is unmounted,
which releases the camera.

## Look

The pane is dark whatever the page's mode: a code reads best on a dark
surround. The frame is square for a QR (64% of the pane's width, at most
260px) and a 5:2 band for a 1D ask (88%, at most 400px); with `aimRatio` a QR
frame is that share of the shorter side. Its line is 3px, `aimIdle` while the
camera starts and `aim` once frames are read; the veil covers the preview
outside it. A host passes its own roles through `palette`. The pane reserves
no room for its `children`.

The pane needs a definite size: `flex: 1` in a column, or a height. On the web
it is a size container, so the frame is sized by the pane, not the window.

## Web

`getUserMedia` with `facingMode: environment`, behind the `isSecureContext`
check. A QR ask decodes the whole frame scaled to a 480px long edge; a 1D ask
also asks the lens for 1920x1080 and, when the whole frame reads nothing, a
full-width band through the middle at the sensor's own resolution (FUT-2259).
Five ticks a second.

The decoder is `BarcodeDetector` where it covers what was asked; for a 1D ask
on a browser without it (iOS Safari), the `zxing-wasm` ponyfill
(`barcode-detector/pure`); else `jsqr`. Both fallbacks are imported only when
chosen. The ponyfill's `.wasm` is imported with Vite's `?url` suffix, left
as written in this package's build, so the host's own bundler emits it as an
asset of the host's origin: a host bundles with Vite, or maps `?url` the same way.

## Native

`expo-camera`'s `CameraView` (back camera) with
`barcodeScannerSettings.barcodeTypes` (`qr`, plus `ean13`, `ean8`, `upc_a`,
`upc_e` and `code128` for a 1D ask) and `onBarcodeScanned`; `useCameraPermissions` asks once
per activation. `expo-camera` is an optional peer dependency: a native host
that renders `QrCamera` installs it (Expo SDK 57, `npx expo install
expo-camera`); a web host never loads it. See `NATIVE-NOTES.md`.

## Camera permission each host declares

- **Web**: none to declare. The browser asks on the first `getUserMedia`, and
  only on a secure origin (https, or localhost). A page inside an `iframe`
  needs `allow="camera"` on it.
- **iOS**: `NSCameraUsageDescription` in `Info.plist`, the sentence the
  prompt shows. With Expo, the `expo-camera` config plugin in `app.json`:
  `["expo-camera", { "cameraPermission": "<the host's sentence>" }]`.
- **Android**: `android.permission.CAMERA`, which the `expo-camera` plugin
  adds to the manifest.
