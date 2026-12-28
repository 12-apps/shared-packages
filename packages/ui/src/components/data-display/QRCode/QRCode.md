# QRCode

A QR code a phone scans, drawn the same on the web and on a device. Use it
instead of importing a QR library in a screen.

```tsx
import { QRCode } from '@12-apps/ui/data-display/QRCode';

<QRCode value={payUrl} size={64} title="Código para pagar" />
```

| prop | |
|---|---|
| `value` | what the scanner reads; any text, encoded as UTF-8 |
| `size` | the side, default 128: a number is design px and grows with the reader's text size on the web; `size="px(200)"` stays 200 px (a code in a tile of a fixed size). Both are dp on a device |
| `level` | error correction `L`, `M` (default), `Q`, `H` |
| `quietZone` | light margin in modules, default 0 (the spec's minimum is 4 on a busy background) |
| `title` | the accessible name, read instead of the payload |
| `dataTestId` | default `qr-code` |

It is always black on white, never themed: a scanner needs the dark modules on
a light ground, in night mode too. The matrix comes from `qrcode-generator`
(`qrMatrix`, exported for a host that needs the path itself) and is drawn as one
SVG path with each row's runs merged, `crispEdges`, so it stays sharp at any
size. The web draws an `<svg role="img">`; native draws `react-native-svg`
inside a `View` with `role="img"`; `react-native-svg` has no `shape-rendering`,
so a fractional size there may soften the module edges by one pixel. Give native
a `size` that is a multiple of the module count when it must be pixel-sharp.
