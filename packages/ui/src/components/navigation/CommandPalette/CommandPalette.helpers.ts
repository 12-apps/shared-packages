import type React from 'react';

import type { PaletteCommand } from './CommandPalette.types';

// Arrow keys move the highlight, Enter runs the highlighted command, Escape
// closes. Built outside the effect so the switch does not count against the
// component body.
export const createPaletteKeyHandler = ({
  commandCount,
  selectedCommand,
  setSelectedIndex,
  executeCommand,
  onClose,
}: {
  commandCount: number;
  selectedCommand?: PaletteCommand;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
  executeCommand: (command: PaletteCommand) => void;
  onClose: () => void;
}) => (event: globalThis.KeyboardEvent) => {
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault();
      setSelectedIndex((prev) => (prev < commandCount - 1 ? prev + 1 : prev));
      break;
    case 'ArrowUp':
      event.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
      break;
    case 'Enter':
      event.preventDefault();
      if (selectedCommand) executeCommand(selectedCommand);
      break;
    case 'Escape':
      event.preventDefault();
      onClose();
      break;
  }
};
