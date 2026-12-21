# QrCamera on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Needs `expo-camera` (an optional peer, Expo SDK 57) in the host: a native host that renders `QrCamera` installs it, and declares the camera permission (`NSCameraUsageDescription` on iOS, through the `expo-camera` config plugin).
- Faults are `denied` (the prompt refused, or a permission the platform will not ask for again) and `failed` (`onMountError`, or a request that threw). `unsupported`, `missing` and `busy` are not reported: `expo-camera` gives a mount error a message, not a kind.
- The decoder is the platform's (ML Kit on Android, AVFoundation on iOS) through `onBarcodeScanned`; the web's frame plans (the 480px QR frame, the full-resolution 1D band) do not apply, and a code in shot is reported at the platform's own rate.
- The veil is four bands round the frame, placed from the pane's measured size: the first frame, before `onLayout`, draws the ground with no frame.
- The frame's corners are 12px (20px with `aimRatio`); the web draws them at 3 and 5 of the host theme's `shape.borderRadius`.
- `found` fills the frame with `wash`; there is no `data-solid` attribute.
- `belowAim` is placed from the slot's measured height: on the first frame, before its `onLayout`, it starts on the frame's lower edge, and a slot taller than the room there moves up on the next.
