/**
 * WORDS THAT LOOK LIKE THE TEXT AROUND THEM, FOR BOTH RENDERERS.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */
import type { TextBaseProps } from '../Text/Text.base';

/** What is given is `Text`'s own; what is left out is taken from the text around. */
export type InlineTextBaseProps = Pick<TextBaseProps, 'children' | 'color' | 'weight' | 'testID' | 'dataTestId'> & {
  /** Brings its own line height, as `Text`'s does. */
  size?: TextBaseProps['size'];
};
