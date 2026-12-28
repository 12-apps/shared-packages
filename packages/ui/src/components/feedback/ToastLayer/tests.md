# ToastLayer Test Status Tracking

## Test Files Status

- [x] `ToastLayer.test.stories.tsx` created
- [x] `ToastLayer.test.tsx` (Vitest, web renderer)
- [x] `ToastLayer.native.test.tsx` (Vitest, native renderer on react-native-web)

## Storybook Tests Status

| Test Name                 | Status  | Pass/Fail | Notes                                                    |
| ------------------------- | ------- | --------- | -------------------------------------------------------- |
| Card answers its buttons  | Pending | Not run   | the action and the close button, by name                 |
| Page under it is pressed  | Pending | Not run   | a button under the empty part of the layer still answers |

Legend: Pending | Running | PASS | FAIL

The play stories were type-checked and linted, and never run in a browser by
hand: no status above is a result.

## Static Stories Status

- [x] Default (every severity), Bottom lane, Own body

## Not covered

- No device run: the native renderer is tested on react-native-web only.
- The queue, its timers and its words belong to `@12-apps/notifications` and are tested there.
