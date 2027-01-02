import type * as React from 'react';

import type { WordsAroundProps } from '../../../platform/words-around';
import type { BoxBaseProps } from '../../layout/Box/Box.base';

/** A width and a height, in px on the web and dp on a device. */
export interface DraggableSize {
  width: number;
  height: number;
}

/**
 * Where the box rests, as shares of the screen, so a spot kept on a tall
 * screen is still on the screen once it is turned or resized.
 */
export interface DraggableSpot {
  /**
   * How far across, from 0 (the left edge) to 1 (the right edge), physical in
   * every reading direction. At 0 and 1 the box is held BY that edge, `sideGap`
   * off it, so it grows inwards. `'center'` centres it at any width.
   */
  x: number | 'center';
  /** How far down, 0 to 1, of the height the box leaves. Left out, the box stands `foot` off the bottom. */
  y?: number;
}

/** Where a drag let go of the box: its top left corner, the size it was pressed at, and the screen then. */
export interface DraggableDrop extends DraggableSize {
  left: number;
  top: number;
  /** The screen the corner is counted on. A device counts both from inside its safe area. */
  screen: DraggableSize;
}

/** What the children may draw themselves by. */
export interface DraggableState {
  dragging: boolean;
}

/** What of a `Box` is the place's own, and never its look. */
type PlaceKey =
  | ('children' | 'position' | 'hang' | 'inset' | 'top' | 'right' | 'bottom' | 'left' | 'zIndex')
  | ('direction' | 'align' | 'justify' | 'gap' | 'hover' | 'testID' | 'dataTestId');

/** How a box that is itself a control is drawn: a `Box`'s own look and size, and the `data-*` that go with them. */
export interface DraggableLook extends Omit<BoxBaseProps, PlaceKey>, WordsAroundProps {
  [attribute: `data-${string}`]: string | number | boolean | undefined;
}

/** One length, or one under and one from the theme's `sm` width up. */
export type DraggableGap = number | { xs: number; sm: number };

/**
 * The contract both renderers share. Lengths are px on the web and dp on a
 * device, not design px: a dragged box is placed in the screen's own units.
 */
export interface DraggableBaseProps {
  /** What is dragged, or a function that draws it by whether it is being dragged. */
  children?: React.ReactNode | ((state: DraggableState) => React.ReactNode);
  spot: DraggableSpot;
  /** The box's size at rest, for the sums that place it. It does not size the children. */
  size: DraggableSize;
  /**
   * How far off the bottom the box stands when `spot` has no `y`, and the
   * lowest any `y` may put it: a bar held there is never covered. The web also
   * takes a CSS length; a device adds its bottom safe-area inset. Defaults to 0.
   */
  foot?: number | string;
  /** The least room kept between the box and the screen's edges, dragged or placed by `spot.y`. Defaults to 0. */
  margin?: number;
  /** The room to the edge that holds the box, at a `spot.x` of 0 or 1. Defaults to 0. */
  sideGap?: DraggableGap;
  /** How high the box is drawn. Defaults to the theme's `drawer`. */
  zIndex?: number;
  /** The size drawn WHILE dragged, when it is another one: it is centred on the box that was pressed. */
  draggedSize?: DraggableSize;
  /** Where the box was let go; the host keeps it and gives a new `spot`. Left out, the box cannot be dragged. */
  onDrop?: (drop: DraggableDrop) => void;
  /** Only the controls inside take a press; one between or around them goes to the page under the box. */
  pressThrough?: boolean;
  /** The order the children are laid out in, centred on one line. Defaults to `row`. */
  direction?: 'row' | 'row-reverse';
  /** The room between the children. Defaults to 0. */
  gap?: number;
  /** Casts a shadow of the children's own shape while dragged. Defaults to `false`. */
  lifted?: boolean;
  /**
   * Makes the box itself ONE control, a button, pressed by a tap, a click or a
   * key and never by the end of a drag. Its children are then what that button
   * shows, and hold no control. Left out, the box is only a place.
   */
  onPress?: () => void;
  /** With `onPress`: the button's name, when what it shows does not say it. */
  'aria-label'?: string;
  /** With `onPress`: whether what the button opens is open. */
  'aria-expanded'?: boolean;
  /** With `onPress`: how the button is drawn, or a function that says it by whether it is being dragged. */
  look?: DraggableLook | ((state: DraggableState) => DraggableLook);
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
  /** Any other `data-*` attribute goes on the box. */
  [attribute: `data-${string}`]: string | number | boolean | undefined;
}
