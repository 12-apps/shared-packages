# CornerSeal

A drawing pinned over a corner, tilted, that pops in, fades or hops off.
See CornerSeal.md for every prop and tests.md for what is covered.

## Lint / Type Errors
ESLint on the component's files and all three check-types programs pass. The
guidelines mention `check:component`, but that command and its script are
absent; the package's own scripts apply.

## Testing Scenarios
Unit tests on both renderers cover each phase, `entrance`, `popIn`, reduced
motion, `narrow`, `origin`, `decorative` on and off and the data attributes.
The test stories cover placement, the phases' attributes and the container
query. No device QA is claimed.

## Current
2026-12-28: `top`, `left` and `narrow.left` also take `px(N)` (FUT-7260), unit
tested on both renderers. Not measured in a browser.

2026-12-25: Built for FUT-9127 with `Box`'s `doneRing`. Web render measured in
Storybook against the floor's seal (tilt, origin, shadow, offsets, bounding
box). Native draws no shadow (NATIVE-NOTES.md).
