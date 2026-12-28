# ToastLayer Test Status Tracking

## Test Files Status

- [x] `ToastLayer.test.stories.tsx` created
- [x] `ToastLayer.test.tsx` (Vitest, web renderer)
- [x] `ToastLayer.native.test.tsx` (Vitest, native renderer on react-native-web)
- [x] `ToastLayer.room.test.tsx`, `ToastLayer.room.native.test.tsx`, `toast-room.core.test.ts`: a card on a screen too short for it

## Storybook Tests Status

| Test Name                 | Status  | Pass/Fail | Notes                                                    |
| ------------------------- | ------- | --------- | -------------------------------------------------------- |
| Card answers its buttons  | PASS    | Pass      | the action and the close button, by name                 |
| Page under it is pressed  | PASS    | Pass      | a button under the empty part of the layer still answers |
| Buttons stay in the card  | PASS    | Pass      | 320 to 412 px wide, browser text at 100 to 200%; web only |
| A button's edge and ring  | PASS    | Pass      | in the card's ink, on a real `Button`, by keyboard; web only |
| Buttons on a short screen | PASS    | Pass      | 320 x 480 and 640 x 320 at 200% text, 0 to 2 actions, both edges |
| Sentence scrolls when short | PASS  | Pass      | only while the screen is short, and by keyboard          |
| Stacked toasts            | PASS    | Pass      | three toasts, every button on the screen                 |

Legend: Pending | Running | PASS | FAIL

2026-12-28: every story was played in Chromium in the web Storybook, and every
one not marked web only in the native one (react-native-web), with no error.

## Static Stories Status

- [x] Default (every severity), Bottom lane, Own body

## Not covered

- No device run: the native renderer is tested on react-native-web only.
- The queue, its timers and its words belong to `@12-apps/notifications` and are tested there.
