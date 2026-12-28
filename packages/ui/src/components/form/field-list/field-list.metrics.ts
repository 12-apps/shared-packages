/** The list under a field being typed in: the numbers both renderers draw it with, in px unless said. */
export const FIELD_LIST = {
  /** Its height before it scrolls. */
  maxHeight: 300,
  /** The paper's elevation step. */
  elevation: 8,
  /** The spinner beside a message, and the space between the two in spacing units. */
  spinner: 16,
  gapUnits: 1,
  /** What the cursor adds to the wash of the option that is the value: MUI's `hoverOpacity`. */
  chosenLift: { light: 0.04, dark: 0.08 },
} as const;
