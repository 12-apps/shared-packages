# `@12-apps/ui/utils` on React Native

- `exportRows` opens the system share sheet with the file's text (`Share.share`, titled `<baseName>.<ext>`) instead of downloading it: a phone has no download folder. The CSV and JSON are the web's, byte for byte (`export-rows.core.ts`).
- `cn` is left out: it joins CSS class names, and a native view has no `className`.
- `dynamicViewportHeight`, `safeAreaBottom`, `VIEWPORT_HEIGHT_FALLBACK`, `DYNAMIC_VIEWPORT_HEIGHT` and `ViewportHeightProperty` are left out: they write CSS (`100vh`, `100dvh`, `env(safe-area-inset-bottom)`). On native a screen fills its window by flex, and `layout/Screen` or `react-native-safe-area-context` gives the home indicator's inset.
- `revealBlock`, `followBlock` and `FollowOptions` are left out: they find the nearest scrolling ancestor in the DOM and follow it with a `ResizeObserver`, and a native view has neither. A native screen measures its block with `measureInWindow` and scrolls its own `ScrollView` by `revealDelta(block, view, gap)`, which is exported with `REVEAL_GAP`, `RevealBox`, `RevealInset` and `RevealOptions`.
