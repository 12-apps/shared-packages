/**
 * What a caller draws in a native Table or DataGrid, and how a cell holds it to its column.
 */
import * as React from 'react';
import { View, type ViewStyle } from 'react-native';

import { HolderTypeContext, type HolderType } from '../../../platform/holder-type.native';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { flatten } from '../../../platform/text-runs';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text.native';

import { TABLE_DENSITY_METRICS } from './Table.metrics';
import type { TableDensity } from './Table.types.native';
import { isTextElement } from './TableCellWords.native';

const HELD: ViewStyle = { flexShrink: 1, minWidth: 0 };

/**
 * Content held to its column: a word wider than the column breaks inside it.
 * Drawn straight in the cell's row, react-native-web gives it its longest
 * word's width and the cell's clip cuts it.
 */
export const Held: React.FC<{ children: React.ReactNode }> = ({ children }) => <View style={HELD}>{children}</View>;

/**
 * A text that is all a caller draws in a cell, held to the cell, where words
 * joined into one run (`KeepTogether`) would be cut. The text takes the style
 * itself, under the caller's own. Beside anything else it is left as given:
 * two texts that may both shrink would break a short amount inside its digits
 * for the sake of a long note.
 */
const holdLoneText = (content: React.ReactNode): React.ReactNode => {
  const [only, ...others] = flatten(content);
  if (others.length > 0 || !isTextElement(only)) return content;
  return React.cloneElement(only, { style: [HELD, only.props.style] });
};

/** The style a caller's bare text takes in a cell or a custom row: the cell's own type at the table's density. */
export const cellTextStyle = (theme: UiTheme, density: TableDensity): HolderType['style'] => ({
  ...muiTypeStyle(theme, 'body2', TABLE_DENSITY_METRICS[density].fontSize * theme.density.factor),
  color: theme.palette.text.primary,
});

type Drawn = [content: React.ReactNode, theme: UiTheme, density: TableDensity, lines?: number, maxScale?: number];

const draw = (
  [content, theme, density, lines, maxScale]: Drawn,
  laid: (drawn: React.ReactNode) => React.ReactNode,
): React.ReactNode => {
  if (content === null || content === undefined || typeof content === 'boolean') return null;
  const text = plainText(content);
  if (text !== null) {
    return (
      <Text size={TABLE_DENSITY_METRICS[density].fontSize} lines={lines} maxFontSizeMultiplier={maxScale}>
        {text}
      </Text>
    );
  }
  // The text runs among a caller's elements take the same cap, so a fixed row's text never outgrows it (FUT-8673).
  const style = cellTextStyle(theme, density);
  return (
    <HolderTypeContext.Provider value={{ style, maxFontScale: maxScale }}>
      {laid(renderTextChildren(content, style, undefined, maxScale))}
    </HolderTypeContext.Provider>
  );
};

/**
 * A caller's cell or row output, safe for a View: React Native throws on a bare string or
 * number there, so text runs are wrapped in a Text and elements render as given.
 */
export const callerContent = (...drawn: Drawn): React.ReactNode => draw(drawn, content => content);

/**
 * {@link callerContent} for a cell or a header, which lays what it holds in a row: its lone text is held to it
 * (see {@link holdLoneText}). Never for a slot that is a column, where the hold would cut a text's height.
 */
export const callerCell = (...drawn: Drawn): React.ReactNode => draw(drawn, holdLoneText);
