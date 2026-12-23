import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';
import type { ReactNode } from 'react';

/**
 * THE PROPS BOTH RENDERERS TAKE. No MUI and no react-native in this file: it
 * is in both declaration outputs.
 */
export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  shortcut?: string;
  disabled?: boolean;
  action?: () => void;
  category?: string;
  keywords?: string[];
}

export interface CommandBaseProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  items?: CommandItem[];
  placeholder?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  onSelect?: (item: CommandItem) => void;
  variant?: 'default' | 'glass' | 'gradient' | 'minimal' | 'elevated';
  size?: SizeValue;
  color?: ColorValue;
  glow?: boolean;
  pulse?: boolean;
  loading?: boolean;
  disabled?: boolean;
  emptyMessage?: string;
  showCategories?: boolean;
  showShortcuts?: boolean;
  showDescriptions?: boolean;
  autoFocus?: boolean;
  closeOnSelect?: boolean;
  searchKeys?: string[];
  customFilter?: (item: CommandItem, search: string) => boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  onClick?: () => void;
  children?: ReactNode;
  dataTestId?: string;
}

export interface CommandInputBaseProps {
  placeholder?: string;
  value?: string;
  onChange?: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  dataTestId?: string;
}

export interface CommandListBaseProps {
  items?: CommandItem[];
  value?: string;
  onSelect?: (item: CommandItem) => void;
  selectedId?: string;
  emptyMessage?: string;
  showCategories?: boolean;
  showShortcuts?: boolean;
  showDescriptions?: boolean;
  loading?: boolean;
  dataTestId?: string;
}

export interface CommandGroupBaseProps {
  heading?: string;
  items?: CommandItem[];
  onSelect?: (item: CommandItem) => void;
  selectedId?: string;
  showShortcuts?: boolean;
  showDescriptions?: boolean;
  dataTestId?: string;
}

export interface CommandItemBaseProps extends CommandItem {
  selected?: boolean;
  onSelect?: () => void;
  showShortcut?: boolean;
  showDescription?: boolean;
  dataTestId?: string;
}

export interface CommandEmptyBaseProps {
  message?: string;
  dataTestId?: string;
}

export interface CommandLoadingBaseProps {
  message?: string;
  dataTestId?: string;
}
