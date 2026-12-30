import { useCallback, useEffect, useMemo, useState } from 'react';

import type { CommandBaseProps, CommandItem } from './Command.base';
import { EN_US_COMMAND_LABELS } from '../../../copy/en-US.command';

/**
 * THE RULES BOTH `Command` RENDERERS FOLLOW: the defaults, the search, the
 * grouping, and what choosing an item does. No MUI, DOM or react-native here.
 */

type CommandDefaultedKeys =
  | 'open'
  | 'items'
  | 'placeholder'
  | 'value'
  | 'variant'
  | 'size'
  | 'color'
  | 'glow'
  | 'pulse'
  | 'loading'
  | 'disabled'
  | 'emptyMessage'
  | 'showCategories'
  | 'showShortcuts'
  | 'showDescriptions'
  | 'autoFocus'
  | 'closeOnSelect';

/** The props with every default filled in, for either renderer's own `P`. */
export type ResolvedCommandProps<P extends CommandBaseProps = CommandBaseProps> = P &
  Required<Pick<CommandBaseProps, CommandDefaultedKeys>>;

const COMMAND_DEFAULTS: Pick<CommandBaseProps, CommandDefaultedKeys> = {
  open: false,
  items: [],
  placeholder: EN_US_COMMAND_LABELS.placeholder,
  value: '',
  variant: 'default',
  size: 'md',
  color: 'primary',
  glow: false,
  pulse: false,
  loading: false,
  disabled: false,
  emptyMessage: EN_US_COMMAND_LABELS.empty,
  showCategories: true,
  showShortcuts: true,
  showDescriptions: true,
  autoFocus: true,
  closeOnSelect: true,
};

// Strips explicitly-undefined props before the merge, so `size={undefined}` still
// falls back to the default exactly as a destructuring default would.
const definedProps = <P extends CommandBaseProps>(props: P): Partial<P> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<P>;

export const resolveCommandProps = <P extends CommandBaseProps>(props: P): ResolvedCommandProps<P> =>
  ({ ...COMMAND_DEFAULTS, ...definedProps(props) }) as ResolvedCommandProps<P>;

/** An item matches on its label, its description, or any of its keywords. */
const matches = (item: CommandItem, search: string): boolean => {
  const searchTargets = [
    item.label.toLowerCase(),
    item.description?.toLowerCase(),
    ...(item.keywords || []).map((k) => k.toLowerCase()),
  ];
  return searchTargets.some((target) => target?.includes(search));
};

const useFilteredItems = (
  items: CommandItem[],
  search: string,
  customFilter: CommandBaseProps['customFilter'],
) =>
  useMemo(() => {
    if (!search) return items;

    if (customFilter) {
      return items.filter((item) => customFilter(item, search));
    }

    const searchLower = search.toLowerCase();
    return items.filter((item) => matches(item, searchLower));
  }, [items, search, customFilter]);

/** The items under their category, in the order each category first appears. */
export const groupItems = (
  items: CommandItem[],
  showCategories: boolean | undefined,
): Record<string, CommandItem[]> => {
  if (!showCategories) return { '': items };

  // No prototype: a plain object already has a `constructor` and a `toString`, which are no groups.
  const groups = Object.create(null) as Record<string, CommandItem[]>;
  items.forEach(item => {
    const category = item.category || '';
    if (!groups[category]) groups[category] = [];
    groups[category].push(item);
  });
  return groups;
};

/** The query, the items it leaves, and what choosing one does. */
export const useCommandState = (props: ResolvedCommandProps) => {
  const { items, value, customFilter } = props;
  const { onValueChange, onSelect, onOpenChange, closeOnSelect } = props;

  const [internalValue, setInternalValue] = useState(value);

  useEffect(() => {
    setInternalValue(value);
  }, [value]);

  const handleValueChange = useCallback(
    (newValue: string) => {
      setInternalValue(newValue);
      onValueChange?.(newValue);
    },
    [onValueChange],
  );

  const filteredItems = useFilteredItems(items, internalValue, customFilter);

  const handleSelect = useCallback(
    (item: CommandItem) => {
      if (item.disabled) return;

      item.action?.();
      onSelect?.(item);

      if (closeOnSelect) {
        onOpenChange?.(false);
        setInternalValue('');
      }
    },
    [onSelect, onOpenChange, closeOnSelect],
  );

  return { internalValue, filteredItems, handleValueChange, handleSelect };
};
