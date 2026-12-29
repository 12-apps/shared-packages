import * as React from 'react';
import { useWindowDimensions } from 'react-native';

import { textStepOf } from '../components/typography/Text/Text.metrics';
import { ICON_TEXT_SCALE } from '../icons/Icon.types';

/** The size the nearest ui `Text` draws at, before the reader's own text scale. */
export interface TextDrawnSize {
  fontSize: number;
  /** The most the reader's text scale may grow it: 1 when the text does not follow it. */
  maxFontScale: number;
}

const BODY: TextDrawnSize = { fontSize: textStepOf('md').fontSize, maxFontScale: Infinity };

/**
 * React Native has no inherited font size a component can read, so `Text`
 * gives its own here for `Icon size="text"`.
 */
export const TextSizeContext = React.createContext<TextDrawnSize | null>(null);

/**
 * The size a text `Link` draws at, for `InlineText` alone: an icon or a `Text`
 * in a link that stands outside any `Text` keeps the size of its own.
 */
export const LinkSizeContext = React.createContext<TextDrawnSize | null>(null);

/** What `Text` puts in the context, from its resolved size and React Native's two scaling props. */
export function useTextDrawnSize(
  fontSize: number,
  allowFontScaling: boolean | undefined,
  maxFontSizeMultiplier: number | null | undefined,
): TextDrawnSize {
  const cap = maxFontSizeMultiplier && maxFontSizeMultiplier >= 1 ? maxFontSizeMultiplier : Infinity;
  const maxFontScale = allowFontScaling === false ? 1 : cap;
  return React.useMemo(() => ({ fontSize, maxFontScale }), [fontSize, maxFontScale]);
}

/** `Icon size="text"` in px, on the reader's text scale, and whether it is inside a ui `Text`. */
export function useTextIconSize(): { px: number; inText: boolean } {
  const { fontScale } = useWindowDimensions();
  const around = React.useContext(TextSizeContext);
  const { fontSize, maxFontScale } = around ?? BODY;
  return { px: fontSize * ICON_TEXT_SCALE * Math.min(fontScale, maxFontScale), inText: around !== null };
}
