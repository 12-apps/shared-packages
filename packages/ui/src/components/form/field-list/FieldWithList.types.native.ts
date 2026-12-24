import type * as React from 'react';

export interface FieldListRow {
  key: string;
  /** The element id `aria-activedescendant` names. */
  id: string;
  content: React.ReactNode;
  selected: boolean;
  /** The field's present value, painted as `Select` paints it. */
  chosen?: boolean | undefined;
  /** Read out and drawn, and never picked. */
  disabled?: boolean | undefined;
  onPick: () => void;
  testID?: string | undefined;
}

/** A line under the rows, or alone: loading, or nothing found. */
export interface FieldListMessage {
  text: string;
  busy?: boolean | undefined;
  testID?: string | undefined;
}

export interface FieldWithListProps {
  /** The field alone: the list takes its width and its edge. */
  children: React.ReactNode;
  open: boolean;
  /** Tap outside, Back: every way out that is not the field's own. */
  onDismiss: () => void;
  /** The element id the field's `aria-controls` names. */
  listId: string;
  /** What the list is called. */
  label?: string | undefined;
  rows: ReadonlyArray<FieldListRow>;
  /** The row under the keyboard's cursor, -1 for none. */
  activeIndex: number;
  /** The text the rows answer. When it changes, a list scrolled by hand goes back to the cursor, or to its first row. */
  query: string;
  /** A pointer went over a row. */
  onHover?: ((index: number) => void) | undefined;
  message?: FieldListMessage | undefined;
  /** What a screen reader is told while the list is open, each time it changes. */
  spoken: string;
  paperTestID?: string | undefined;
  listTestID?: string | undefined;
}
