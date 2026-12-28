# ToastLayer Test Status Tracking

## Test Files Status

- [x] `ToastLayer.test.stories.tsx` created
- [x] `ToastLayer.test.tsx` (Vitest, web renderer)
- [x] `ToastLayer.native.test.tsx` (Vitest, native renderer on react-native-web)

## Storybook Tests Status

| Test Name                 | Status  | Pass/Fail | Notes                                                    |
| ------------------------- | ------- | --------- | -------------------------------------------------------- |
| Card answers its buttons  | PASS    | Pass      | the action and the close button, by name                 |
| Page under it is pressed  | PASS    | Pass      | a button under the empty part of the layer still answers |
| Buttons stay in the card  | PASS    | Pass      | 320 to 412 px wide, browser text at 100 to 200%          |
| A button's edge and ring  | PASS    | Pass      | in the card's ink, on a real `Button`, by keyboard       |

Legend: Pending | Running | PASS | FAIL

2026-12-28: every story was opened in Chromium in the web Storybook and in the
native one (react-native-web), with no error on play.

## Static Stories Status

- [x] Default (every severity), Bottom lane, Own body

## Not covered

- No device run: the native renderer is tested on react-native-web only.
- The queue, its timers and its words belong to `@12-apps/notifications` and are tested there.
