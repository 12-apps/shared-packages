/**
 * The layout and density previews on the native renderer, drawn as the web's
 * are (`data-views-glyphs.tsx`): plain blocks in a 32 × 24 frame that show the
 * spacing and proportion a setting gives, before the tap. Active blocks take
 * the accent; idle ones the theme's disabled ink, as `action.disabled` on the
 * web. Every length is design px at the theme's density.
 */
import type React from 'react';

import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { decomposeColor } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';
import type { BoxBackground, BoxTint } from '../../layout/Box/Box.base';
import { Box } from '../../layout/Box/Box.native';

/** The glyph's own footprint in design px, so every tile in a picker lines up. */
export const GLYPH_FRAME = { width: 32, height: 24 } as const;

/** Design px at the theme's density. */
const px = (theme: UiTheme, design: number): number => design * theme.density.factor;

/** Design px as the Box's spacing units, for `gap`. */
const gapOf = (theme: UiTheme, design: number): number => px(theme, design) / theme.spacingUnit;

/**
 * A block's paint: the accent when the setting is the chosen one, else the
 * body ink at `action.disabled`'s own alpha (the web's idle bars).
 */
export function glyphPaint(theme: UiTheme, active: boolean): { bg?: BoxBackground; tint?: BoxTint } {
  if (active) return { bg: 'primary' };
  return { tint: { color: 'text', alpha: decomposeColor(theme.palette.action.disabled).values[3] ?? 1 } };
}

function Frame({ testID, children, ...layout }: { testID?: string; children: React.ReactNode } & React.ComponentProps<typeof Box>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Box testID={testID} width={px(theme, GLYPH_FRAME.width)} height={px(theme, GLYPH_FRAME.height)} {...layout}>
      {children}
    </Box>
  );
}

interface GlyphProps {
  active: boolean;
  testID?: string;
}

/** Three rows at a given gap in design px: the table and list density preview (2, 5 and 8, as the web's tiles). */
export function RowsGlyph({ gap, active, testID }: GlyphProps & { gap: number }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Frame testID={testID} justify="center" gap={gapOf(theme, gap)}>
      {[0, 1, 2].map((index) => (
        <Box key={index} height={px(theme, 2)} width="100%" radius="md" {...glyphPaint(theme, active)} />
      ))}
    </Frame>
  );
}

/** A dense three-by-three block grid: the table layout, the header row full and the body faded. */
export function TableGlyph({ active, testID }: GlyphProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Frame testID={testID} gap={gapOf(theme, 2)}>
      {[0, 1, 2].map((row) => (
        <Box key={row} flex={1} direction="row" gap={gapOf(theme, 2)} opacity={row === 0 ? 1 : 0.55}>
          {[0, 1, 2].map((cell) => (
            <Box key={cell} flex={1} radius="sm" {...glyphPaint(theme, active)} />
          ))}
        </Box>
      ))}
    </Frame>
  );
}

/** Full-width rows each carrying a leading dot: the list layout. */
export function ListGlyph({ active, testID }: GlyphProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Frame testID={testID} justify="center" gap={gapOf(theme, 4)}>
      {[0, 1, 2].map((index) => (
        <Box key={index} height={px(theme, 5)} width="100%" radius="sm" direction="row" align="center">
          <Box position="absolute" top={0} bottom={0} left={0} right={0} radius="sm" opacity={0.7} {...glyphPaint(theme, active)} />
          <Box ml={gapOf(theme, 2)} width={px(theme, 3)} height={px(theme, 3)} radius="full" bg="paper" />
        </Box>
      ))}
    </Frame>
  );
}

/**
 * `n` blocks a row over two rows: the cards layout, and the cards density
 * preview, where `n` is how many fit per row.
 */
export function GridGlyph({ n = 3, active, testID }: GlyphProps & { n?: number }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Frame testID={testID} gap={gapOf(theme, 2)}>
      {[0, 1].map((row) => (
        <Box key={row} flex={1} direction="row" gap={gapOf(theme, 2)}>
          {Array.from({ length: n }, (_, cell) => (
            <Box key={cell} flex={1} radius="sm" {...glyphPaint(theme, active)} />
          ))}
        </Box>
      ))}
    </Frame>
  );
}

/** `n` full-height columns: the board's density, fewer and wider being the comfortable end. */
export function ColumnsGlyph({ n, active, testID }: GlyphProps & { n: number }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Frame testID={testID} direction="row" gap={gapOf(theme, 2)}>
      {Array.from({ length: n }, (_, column) => (
        <Box key={column} flex={1} radius="sm" {...glyphPaint(theme, active)} />
      ))}
    </Frame>
  );
}

/** Three columns of three, two and one cards: the board. */
export function BoardGlyph({ active, testID }: GlyphProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Frame testID={testID} direction="row" gap={gapOf(theme, 2)}>
      {[3, 2, 1].map((count, column) => (
        <Box key={column} flex={1} gap={gapOf(theme, 2)}>
          {Array.from({ length: count }, (_, index) => (
            <Box key={index} height={px(theme, 5)} radius="sm" {...glyphPaint(theme, active)} />
          ))}
        </Box>
      ))}
    </Frame>
  );
}

for (const glyph of [RowsGlyph, TableGlyph, ListGlyph, GridGlyph, ColumnsGlyph, BoardGlyph]) {
  (glyph as InlineLevel).inlineLevel = true;
}
