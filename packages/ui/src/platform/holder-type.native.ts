import * as React from 'react';
import type { TextStyle } from 'react-native';

/** The type of a box that holds words, and the most the reader's text scale may grow it there. */
export interface HolderType {
  style: TextStyle & { fontSize: number };
  maxFontScale: number | undefined;
}

/**
 * On the web a box sets the type of the words in it. A device's box sets
 * none, so a box with a type of its own (a table's cell) tells it here, for
 * words that take the look of what is around them.
 */
export const HolderTypeContext = React.createContext<HolderType | null>(null);
