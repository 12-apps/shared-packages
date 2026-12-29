# ToastLayer Test Status Tracking

## Test Files Status

- [x] `ToastLayer.test.stories.tsx` created
- [x] `ToastLayer.test.tsx` (Vitest, web renderer)
- [x] `ToastLayer.drawing.test.tsx`: where the layer stands, how wide it is, that it is over every sheet and takes no tap, its marker, each surface's frame and what moves, on the web
- [x] `ToastLayer.native.test.tsx` (Vitest, native renderer on react-native-web)
- [x] `ToastLayer.room.test.tsx`, `ToastLayer.room.native.test.tsx`: a long message on a short screen

## Storybook Tests Status

| Test Name                 | Status  | Pass/Fail | Notes                                                    |
| ------------------------- | ------- | --------- | -------------------------------------------------------- |
| Card answers its buttons  | PASS    | Pass      | the action and the close button, by name                 |
| Page under it is pressed  | PASS    | Pass      | a button under the empty part of the layer still answers |
| Buttons stay in the card  | PASS    | Pass      | 320 to 412 px wide, browser text at 100 to 200%; web only |
| A surface's place         | PASS    | Pass      | `alignSelf` at start, center and end, alone and under a card, in both Storybooks |
| A button's edge and ring  | PASS    | Pass      | in the card's ink, on a real `Button`, by keyboard; web only |
| Buttons on a short screen | PASS    | Pass      | 320 x 480 and 640 x 320 at 200% text, 0 to 2 actions, both edges; web only |
| Buttons on a tiny screen  | PASS    | Pass      | 320 x 180 at 100% text, the same cases, in both Storybooks |
| A lone card, a notice     | PASS    | Pass      | the column lowered by 150 on 320 x 300: from the lane, from the slot, and two in a pile; web only |
| Which card is alone       | PASS    | Pass      | nine ways to nest one card or several, in the lane and in the slot, measured in a column too short for a card; web only |
| A lone card that fits     | PASS    | Pass      | at the top of the slot; web only |
| Several cards, one child  | PASS    | Pass      | ten cards in 320 x 480 at 100 and 200% text, bare and each in a wrapper: the newest stays; web only |
| A message that fits       | PASS    | Pass      | 390 x 800: no scroll, no group, no stop of the keyboard  |

Legend: Pending | Running | PASS | FAIL

2026-12-29: every story was played in Chromium in the web Storybook, and every
one not marked web only in the native one (react-native-web), with no error.

## Static Stories Status

- [x] Default (every severity), Bottom lane, Placed, Own body

## Not covered

- No device run: the native renderer is tested on react-native-web only.
- The queue, its timers and its words belong to `@12-apps/notifications` and are tested there.
