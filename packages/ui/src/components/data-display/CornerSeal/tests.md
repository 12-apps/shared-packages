# CornerSeal Test Status Tracking

## Test Files Status

- [x] CornerSeal.test.stories.tsx created
- [x] `CornerSeal.test.tsx` (Vitest, web renderer)
- [x] `CornerSeal.native.test.tsx` (Vitest, native renderer on react-native-web)
- [x] Core categories implemented (phases, motion, reduced motion, container width, accessibility, data attributes)

## Storybook Tests Status

### Test Results

| Test Name                  | Status | Pass/Fail | Notes                                                              |
| -------------------------- | ------ | --------- | ------------------------------------------------------------------ |
| Pinned over the corner     | PASS   | Pass      | absolute, top and left as given, takes no click, hidden from AT    |
| Phases are announced       | PASS   | Pass      | `data-seal`, `data-seal-phase`, `data-seal-motion` per phase       |
| Narrow container moves it  | PASS   | Pass      | `narrow.left` under the container width (web render only)          |
| Named drawing is exposed   | PASS   | Pass      | `decorative={false}` leaves the drawing to assistive technology    |

Legend: Pending | Running | PASS | FAIL

## Static Stories Status

- [x] Default story
- [x] Phases (shown, entrance, leaving, exiting)
- [x] Narrow container story
- [x] Floor story (the measured numbers of the floor's seal)

## Not covered

- No device run: the native renderer is tested on react-native-web only.
- The pop-in's and the hop's frames are not sampled; the tests read which animation is written, its duration and its curve.
