import Fuse from 'fuse.js';
import type React from 'react';
import { useCallback, useMemo, useState } from 'react';

import type { PaletteCommand } from './CommandPalette.base';
import { EN_US_COMMAND_PALETTE_COPY } from '../../../en-US.navigation';

/** What the palette finds, groups and remembers, on both renderers. */

const RECENT_LIMIT = 5;

/** A category as the end of a test id. */
export const slug = (value: string): string => value.toLowerCase().replace(/\s+/g, '-');

// An id that is no longer among the commands is dropped, and one given twice counts once.
const commandsById = (commands: PaletteCommand[], ids: string[]): PaletteCommand[] =>
  [...new Set(ids)].map((id) => commands.find((command) => command.id === id)).filter(Boolean) as PaletteCommand[];

export const groupByCategory = (
  commands: PaletteCommand[],
  generalLabel: string = EN_US_COMMAND_PALETTE_COPY.general,
): Record<string, PaletteCommand[]> => {
  // No prototype: a plain object already has a `constructor` and a `toString`, which are no groups.
  const groups = Object.create(null) as Record<string, PaletteCommand[]>;

  for (const command of commands) {
    const category = command.category || generalLabel;
    groups[category] = groups[category] ?? [];
    groups[category].push(command);
  }

  return groups;
};

/**
 * What the list draws: the recent commands, then the rest by category. Each
 * command has one place. `filteredCommands` is all of it in the order it is
 * drawn, which is the order the keyboard moves in.
 *
 * With a query there are no recent commands, only what the fuzzy search returns.
 */
export const arrangeCommands = ({
  commands,
  searchQuery,
  fuse,
  showRecent,
  recentCommandIds,
  generalLabel,
}: {
  commands: PaletteCommand[];
  searchQuery: string;
  fuse: Fuse<PaletteCommand>;
  showRecent?: boolean;
  recentCommandIds: string[];
  generalLabel?: string;
}) => {
  const found = searchQuery ? fuse.search(searchQuery).map((result) => result.item) : commands;
  const recentCommands = !searchQuery && showRecent ? commandsById(commands, recentCommandIds) : [];
  const groupedCommands = groupByCategory(
    found.filter((command) => !recentCommands.some(({ id }) => id === command.id)),
    generalLabel,
  );
  return {
    recentCommands,
    groupedCommands,
    filteredCommands: [...recentCommands, ...Object.values(groupedCommands).flat()],
  };
};

// The fuzzy index and the lists it feeds.
const useCommandSearch = ({
  commands,
  searchQuery,
  showRecent,
  recentCommandIds,
  generalLabel,
}: {
  commands: PaletteCommand[];
  searchQuery: string;
  showRecent?: boolean;
  recentCommandIds: string[];
  generalLabel?: string;
}) => {
  const fuse = useMemo(
    () =>
      new Fuse(commands, {
        keys: ['label', 'description', 'keywords', 'category'],
        threshold: 0.3,
        includeScore: true,
      }),
    [commands],
  );

  return useMemo(
    () => arrangeCommands({ commands, searchQuery, fuse, showRecent, recentCommandIds, generalLabel }),
    [searchQuery, commands, fuse, showRecent, recentCommandIds, generalLabel],
  );
};

// Running a command records it as recent, fires the caller's callback and closes
// the palette.
const useExecuteCommand = ({
  setRecentCommandIds,
  onCommandExecute,
  onClose,
}: {
  setRecentCommandIds: React.Dispatch<React.SetStateAction<string[]>>;
  onCommandExecute?: (command: PaletteCommand) => void;
  onClose: () => void;
}) =>
  useCallback(
    (command: PaletteCommand) => {
      setRecentCommandIds((prev) =>
        [command.id, ...prev.filter((id) => id !== command.id)].slice(0, RECENT_LIMIT),
      );

      command.action();
      onCommandExecute?.(command);
      onClose();
    },
    [setRecentCommandIds, onCommandExecute, onClose],
  );

/** The query, the recent ids, and the lists and the command runner they feed. */
export const usePaletteState = ({
  commands,
  showRecent,
  recentCommands,
  onCommandExecute,
  onClose,
  generalLabel,
}: {
  commands: PaletteCommand[];
  showRecent?: boolean;
  recentCommands: string[];
  onCommandExecute?: (command: PaletteCommand) => void;
  onClose: () => void;
  generalLabel?: string;
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [recentCommandIds, setRecentCommandIds] = useState<string[]>(recentCommands);

  const lists = useCommandSearch({
    commands,
    searchQuery,
    showRecent,
    recentCommandIds,
    generalLabel,
  });

  const executeCommand = useExecuteCommand({ setRecentCommandIds, onCommandExecute, onClose });

  return { searchQuery, setSearchQuery, ...lists, executeCommand };
};
