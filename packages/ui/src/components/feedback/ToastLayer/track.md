# ToastLayer

The layer, card and frame a toast queue is drawn with.
See ToastLayer.md for every prop and tests.md for what is covered.

## Lint / Type Errors
ESLint on the component's files and all three check-types programs pass.

## Testing Scenarios
Web: density, the button floor, a long message on a short screen
and what is drawn. Native: placement and safe
area, keyboard, touches that pass, the host it is drawn by, the slot, the
pauses, a long message on a short screen, live regions and iOS announcements, the card's buttons at each density,
the entrance with and without reduced motion, and the contrast of every
unfilled button on the inverse ground. No device QA is claimed.

## Current
2026-12-28: Built for FUT-7304. The web drawing moved here from
`@12-apps/notifications/toast/react`; the native renderer shares its layer with
`feedback/Toast` and `feedback/Sonner` (`toast-host/ToastOverlay.native.tsx`).
2026-12-29: `ToastSurface` takes `alignSelf` in place of `sx`, and the style handles left the entry (FUT-9370).
