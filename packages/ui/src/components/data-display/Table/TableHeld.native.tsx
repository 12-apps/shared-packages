/**
 * How a native Table's or DataGrid's cell holds what it shows to its column.
 */
import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { flatten } from '../../../platform/text-runs';

import { isTextElement } from './TableCellWords.native';

const HELD: ViewStyle = { flexShrink: 1, minWidth: 0 };

/**
 * Content held to its column: a word wider than the column breaks inside it.
 * Drawn straight in the cell's row, react-native-web gives it its longest
 * word's width and the cell's clip cuts it.
 */
export const Held: React.FC<{ children: React.ReactNode }> = ({ children }) => <View style={HELD}>{children}</View>;

/**
 * What a caller draws in a cell, each text drawn straight in it held to the cell,
 * where words joined into one run (`KeepTogether`) would be cut. The text takes
 * the style itself, under the caller's own; anything else is left as given.
 */
export const holdTexts = (content: React.ReactNode): React.ReactNode =>
  flatten(content).map(child =>
    isTextElement(child) ? React.cloneElement(child, { style: [HELD, child.props.style] }) : child,
  );
