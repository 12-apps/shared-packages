import type React from 'react';
import { useEffect, useRef, useState } from 'react';

import { createPaletteKeyHandler } from './CommandPalette.helpers';
import { usePaletteState } from './CommandPalette.state';
import type { PaletteCommand } from './CommandPalette.types';

const FOCUS_DELAY_MS = 100;

// The highlight resets on every new query; opening the palette focuses the input
// and closing it clears the query.
const useSelectionReset = ({
  open,
  searchQuery,
  searchInputRef,
  setSearchQuery,
  setSelectedIndex,
}: {
  open: boolean;
  searchQuery: string;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
}) => {
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery, setSelectedIndex]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, FOCUS_DELAY_MS);
      return;
    }

    setSearchQuery('');
    setSelectedIndex(0);
  }, [open, searchInputRef, setSearchQuery, setSelectedIndex]);
};

// Global key handling while the palette is open, plus keeping the highlighted
// row scrolled into view.
const usePaletteKeyboard = ({
  open,
  selectedIndex,
  filteredCommands,
  listRef,
  setSelectedIndex,
  executeCommand,
  onClose,
}: {
  open: boolean;
  selectedIndex: number;
  filteredCommands: PaletteCommand[];
  listRef: React.RefObject<globalThis.HTMLUListElement | null>;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
  executeCommand: (command: PaletteCommand) => void;
  onClose: () => void;
}) => {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = createPaletteKeyHandler({
      commandCount: filteredCommands.length,
      selectedCommand: filteredCommands[selectedIndex],
      setSelectedIndex,
      executeCommand,
      onClose,
    });

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, selectedIndex, filteredCommands, setSelectedIndex, executeCommand, onClose]);

  useEffect(() => {
    const selectedElement = listRef.current?.querySelector(
      `[data-index="${selectedIndex}"]`,
    ) as HTMLElement | null;

    selectedElement?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedIndex, listRef]);
};

// All of the palette's state: the query, the highlighted row, the derived lists
// and the effects that keep them in sync. Grouped here so the exported component
// is prop defaults plus markup.
export const useCommandPalette = ({
  open,
  commands,
  showRecent,
  recentCommands,
  onCommandExecute,
  onClose,
  generalLabel,
}: {
  open: boolean;
  generalLabel?: string;
  commands: PaletteCommand[];
  showRecent?: boolean;
  recentCommands: string[];
  onCommandExecute?: (command: PaletteCommand) => void;
  onClose: () => void;
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<globalThis.HTMLUListElement>(null);

  const { searchQuery, setSearchQuery, recentCommands: recentRows, filteredCommands, groupedCommands, executeCommand } =
    usePaletteState({ commands, showRecent, recentCommands, onCommandExecute, onClose, generalLabel });

  useSelectionReset({ open, searchQuery, searchInputRef, setSearchQuery, setSelectedIndex });

  usePaletteKeyboard({
    open,
    selectedIndex,
    filteredCommands,
    listRef,
    setSelectedIndex,
    executeCommand,
    onClose,
  });

  return {
    searchQuery,
    setSearchQuery,
    selectedIndex,
    setSelectedIndex,
    searchInputRef,
    listRef,
    filteredCommands,
    groupedCommands,
    executeCommand,
    recentRows,
  };
};
