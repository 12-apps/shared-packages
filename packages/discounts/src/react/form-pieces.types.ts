import type { ReactNode } from "react";

import type { CompleteDiscountsWebCopy } from "./copy";
import type { Pendencia, StripChip } from "./step-keys";

/**
 * What the form's screens ask of the few pieces the two renderers draw
 * differently (`form-pieces.tsx` in a browser, `form-pieces.native.tsx` on a
 * device). A screen names the piece and what it is for; how it is drawn lives
 * in the pair, once per renderer, and nowhere in a screen.
 */

/** The pendências' list: each entry opens its step at the field. */
export interface IssuesPanelProps {
  /** The id the "N pendências" button controls. */
  id: string;
  copy: CompleteDiscountsWebCopy;
  issues: readonly Pendencia[];
  onIssue: (issue: Pendencia) => void;
}

/** The status strip of an existing discount: one chip per rule, each opening its field. */
export interface StatusStripProps {
  copy: CompleteDiscountsWebCopy;
  chips: readonly StripChip[];
  onChip: (chip: StripChip) => void;
  /**
   * Where the strip leaves which chip it was on when the chrome draws it in
   * another place (in the row, or under it), and where the strip drawn there
   * picks it up: the chip that had the keyboard keeps it.
   */
  carry?: StripCarry;
}

/** The chip a strip was on when it was taken off the screen, and whether that chip had the focus. */
export interface StripCarry {
  current: { active: number; focused: boolean } | null;
}

/** A line of words that acts as a button, on the chrome's row. */
export interface TextActionProps {
  label: string;
  onPress: () => void;
  dataTestId: string;
}

/** Fields side by side where there is room for them, one under the other where there is not. */
export interface FieldGridProps {
  columns: 2 | 3;
  children: ReactNode;
}

/** A group of radios under the label that names it. */
export interface LabelledRadiosProps {
  label: string;
  name: string;
  value: string;
  options: readonly { value: string; label: string; dataTestId: string }[];
  onChange: (next: string) => void;
  dataTestId: string;
}

/** The box a day is typed in; the mask and the form value stay with `date-field`. */
export interface DayInputProps {
  name: string;
  /** The test id of the `<input>`; the holder's is this one and `-box`. */
  testId: string;
  placeholder: string;
  value: string;
  error: boolean;
  /** Shown, never editable, drawn disabled. */
  disabled: boolean;
  /** Shown, never editable, and still read: its value in the ordinary ink. */
  readOnly: boolean;
  /** The id of a line elsewhere that describes this box. */
  describedBy: string | undefined;
  onLeave: () => void;
  onType: (typed: string) => void;
}
