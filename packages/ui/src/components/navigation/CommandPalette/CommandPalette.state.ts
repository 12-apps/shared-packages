import Fuse from 'fuse.js';
import type React from 'react';
import { useCallback, useMemo, useState } from 'react';

import type { PaletteCommand } from './CommandPalette.base';
import { EN_US_COMMAND_PALETTE_COPY } from '../../../en-US.navigation';

/** What the palette finds, groups and remembers, on both renderers. */

const RECENT_LIMIT = 5;

/** Fuse's match score, from 0 (exact) to 1 (anything): how loose a search may be. */
const MATCH_SCORE_LIMIT = 0.3;

/** A category as the end of a test id. */
export const slug = (value: string): string => value.toLowerCase().replace(/\s+/g, '-');

// An id that is no longer among the commands is dropped.
const commandsById = (commands: PaletteCommand[], ids: string[]): PaletteCommand[] =>
  ids.map((id) => commands.find((command) => command.id === id)).filter(Boolean) as PaletteCommand[];

/** The commands of the recent section, or `null` where there is no section. */
export const recentSection = ({
  commands,
  searchQuery,
  showRecent,
  recentCommandIds,
}: {
  commands: PaletteCommand[];
  searchQuery: string;
  showRecent?: boolean;
  recentCommandIds: string[];
}): PaletteCommand[] | null =>
  !searchQuery && showRecent && recentCommandIds.length > 0 ? commandsById(commands, recentCommandIds) : null;

// Without a query the list is the recent commands first, then the rest; with one
// it is whatever fuzzy search returns.
export const filterCommands = ({
  commands,
  searchQuery,
  fuse,
  showRecent,
  recentCommandIds,
}: {
  commands: PaletteCommand[];
  searchQuery: string;
  fuse: Fuse<PaletteCommand>;
  showRecent?: boolean;
  recentCommandIds: string[];
}): PaletteCommand[] => {
  if (searchQuery) {
    return fuse.search(searchQuery).map((result) => result.item);
  }

  if (!showRecent || recentCommandIds.length === 0) {
    return commands;
  }

  const recent = commandsById(commands, recentCommandIds);

  return [...recent, ...commands.filter((command) => !recentCommandIds.includes(command.id))];
};

export const groupByCategory = (
  commands: PaletteCommand[],
  generalLabel: string = EN_US_COMMAND_PALETTE_COPY.general,
): Record<string, PaletteCommand[]> => {
  const groups: Record<string, PaletteCommand[]> = {};

  for (const command of commands) {
    const category = command.category || generalLabel;
    groups[category] = groups[category] ?? [];
    groups[category].push(command);
  }

  return groups;
};

// The fuzzy index and the two derived lists it feeds.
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
        threshold: MATCH_SCORE_LIMIT,
        includeScore: true,
      }),
    [commands],
  );

  const filteredCommands = useMemo(
    () => filterCommands({ commands, searchQuery, fuse, showRecent, recentCommandIds }),
    [searchQuery, commands, fuse, showRecent, recentCommandIds],
  );

  const groupedCommands = useMemo(
    () => groupByCategory(filteredCommands, generalLabel),
    [filteredCommands, generalLabel],
  );

  return { filteredCommands, groupedCommands };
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

  const { filteredCommands, groupedCommands } = useCommandSearch({
    commands,
    searchQuery,
    showRecent,
    recentCommandIds,
    generalLabel,
  });

  const executeCommand = useExecuteCommand({ setRecentCommandIds, onCommandExecute, onClose });

  return { searchQuery, setSearchQuery, filteredCommands, groupedCommands, executeCommand, recentCommandIds };
};
