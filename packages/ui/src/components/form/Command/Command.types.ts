import type React from 'react';

import type {
  CommandBaseProps,
  CommandEmptyBaseProps,
  CommandGroupBaseProps,
  CommandInputBaseProps,
  CommandItemBaseProps,
  CommandListBaseProps,
  CommandLoadingBaseProps,
} from './Command.base';

export type { CommandItem } from './Command.base';

/** What every web part takes on top of the shared contract. */
interface WebStyleProps {
  className?: string;
  style?: React.CSSProperties;
}

export interface CommandProps extends CommandBaseProps, WebStyleProps {
  maxHeight?: number | string;
}

export interface CommandInputProps extends CommandInputBaseProps, WebStyleProps {
  onKeyDown?: (e: React.KeyboardEvent) => void;
}

export interface CommandListProps extends CommandListBaseProps, WebStyleProps {}

export interface CommandGroupProps extends CommandGroupBaseProps, WebStyleProps {}

export interface CommandItemProps extends CommandItemBaseProps, WebStyleProps {}

export interface CommandEmptyProps extends CommandEmptyBaseProps, WebStyleProps {}

export interface CommandLoadingProps extends CommandLoadingBaseProps, WebStyleProps {}

export type CommandSeparatorProps = WebStyleProps;
