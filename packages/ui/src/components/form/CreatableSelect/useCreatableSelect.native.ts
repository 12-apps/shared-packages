import * as React from 'react';
import { Platform } from 'react-native';

import { offeredRows, opensList, rowAfter, type OfferedRow } from './CreatableSelect.rows.native';
import type { CreatableSelectOption, CreatableSelectProps } from './CreatableSelect.types.native';

type RulesProps = Pick<CreatableSelectProps, 'options' | 'value' | 'onChange' | 'onCreate' | 'createOptionLabel'> & {
  disabled: boolean;
};

export interface CreatableSelectRules {
  text: string;
  selected: CreatableSelectOption | null;
  rows: OfferedRow[];
  activeIndex: number;
  open: boolean;
  focused: boolean;
  /** A create is on its way, so no other starts. */
  creating: boolean;
  setOpen: (open: boolean) => void;
  type: (text: string) => void;
  clear: () => void;
  pick: (row: OfferedRow | undefined) => void;
  highlight: (index: number) => void;
  /** Moves the cursor, or says the key is not one that does. */
  move: (key: string) => boolean;
  focus: () => void;
  blur: () => void;
}

/** One create at a time. `kept` is the text of the one on its way, or of the last one that was refused. */
function useCreate(onCreate: CreatableSelectProps['onCreate']): {
  creating: boolean;
  kept: string | null;
  create: (name: string, typed: string) => Promise<void>;
} {
  const busy = React.useRef(false);
  const [creating, setCreating] = React.useState(false);
  const [kept, setKept] = React.useState<string | null>(null);
  const create = async (name: string, typed: string): Promise<void> => {
    // The state is one render late for a second tap.
    if (busy.current) return;
    busy.current = true;
    setCreating(true);
    setKept(typed);
    try {
      // A refusal is the caller's to show, as on the web: it goes on to the host's own handler.
      await onCreate?.(name);
      setKept(null);
    } finally {
      busy.current = false;
      setCreating(false);
    }
  };
  return { creating, kept, create };
}

/**
 * WHAT THE FIELD SHOWS AND WHAT ITS LIST OFFERS: MUI `Autocomplete`'s rules for
 * a value that must be an option.
 *
 * `draft` is the text while it is not simply the selected option's label. It
 * lasts as long as the focus does, except the text of a create that is on its
 * way or was refused, which waits to be tried again.
 */
export function useCreatableSelect(props: RulesProps): CreatableSelectRules {
  const { options, value, onChange, disabled } = props;
  const selected = options.find((option) => option.value === value) ?? null;
  const [draft, setDraft] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [activeKey, setActiveKey] = React.useState<string | null>(null);
  const { creating, kept, create } = useCreate(props.onCreate);

  const selectedValue = selected?.value ?? null;
  const [seenValue, setSeenValue] = React.useState(selectedValue);
  if (seenValue !== selectedValue) {
    setSeenValue(selectedValue);
    setDraft(null);
  }
  // A browser does not blur a field that is turned off under the caret.
  if (disabled && focused) setFocused(false);
  if (!focused && open) setOpen(false);
  if (!focused && draft !== null && draft !== kept) setDraft(null);

  const label = selected?.label ?? '';
  const text = draft ?? label;
  // The selected option's own name is not a search: the whole list is offered.
  const typed = text === label ? '' : text;
  const rows = open ? offeredRows(options, typed, props.onCreate && props.createOptionLabel) : [];
  const cursor = rows.findIndex((row) => row.key === activeKey);
  const activeIndex = cursor === -1 ? rows.findIndex((row) => row.option !== undefined && row.key === selectedValue) : cursor;

  const show = (next: boolean): void => {
    setOpen(next);
    if (!next) setActiveKey(null);
  };
  const change = (next: string | null): void => {
    if (next !== selectedValue) onChange(next);
  };
  return {
    text,
    selected,
    rows,
    activeIndex,
    open: open && !disabled,
    focused,
    creating,
    setOpen: show,
    type: (next) => {
      setDraft(next);
      setActiveKey(null);
      if (next === '') change(null);
      else setOpen(true);
    },
    clear: () => {
      setDraft('');
      change(null);
    },
    pick: (row) => {
      if (row === undefined || (row.creates !== undefined && creating)) return;
      if (row.option !== undefined) {
        setDraft(row.option.label);
        change(row.option.value);
      } else if (row.creates !== undefined) {
        void create(row.creates, text);
      }
      show(false);
    },
    highlight: (index) => setActiveKey(rows[index]?.key ?? null),
    move: (key) => {
      if (!open) {
        if (opensList(key)) setOpen(true);
        return opensList(key);
      }
      const next = rowAfter(key, activeIndex, rows.length);
      if (next !== null) setActiveKey(rows[next]?.key ?? null);
      return next !== null;
    },
    focus: () => {
      setFocused(true);
      // A finger asks for the list with the same touch that brings the keyboard; Tab alone does not, as on the web.
      if (Platform.OS !== 'web') setOpen(true);
    },
    blur: () => {
      setFocused(false);
      setActiveKey(null);
    },
  };
}
