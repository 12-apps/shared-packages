import type { CommandPaletteBaseProps } from './CommandPalette.base';

export type { PaletteCommand } from './CommandPalette.base';

export interface CommandPaletteProps extends CommandPaletteBaseProps {
  width?: string;
  maxHeight?: string;
}
