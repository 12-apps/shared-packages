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
  /** It has the focus and is not off. */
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
  /** The text was changed, so there is nothing left to try again. */
  forget: () => void;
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
  return { creating, kept, create, forget: () => setKept(null) };
}

interface FieldState {
  draft: string | null;
  open: boolean;
  /** The field has the focus and is not off. */
  active: boolean;
  activeKey: string | null;
  setDraft: (draft: string | null) => void;
  setOpen: (open: boolean) => void;
  setFocused: (focused: boolean) => void;
  setActiveKey: (key: string | null) => void;
}

/**
 * The text being typed, the list and the focus. `draft` is the text while it is
 * not simply the selected option's label: it lasts as long as the field is active,
 * except `kept`, the text of a create, which waits to be tried again.
 */
function useFieldState(selectedValue: string | null, disabled: boolean, kept: string | null): FieldState {
  const [draft, setDraft] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [activeKey, setActiveKey] = React.useState<string | null>(null);
  const [seenValue, setSeenValue] = React.useState(selectedValue);
  if (seenValue !== selectedValue) {
    setSeenValue(selectedValue);
    setDraft(null);
  }
  // Android leaves the focus in a field that is turned off, and says nothing of it when it is on again: so the
  // focus is remembered as it is, and being off is only read over it.
  const active = focused && !disabled;
  // The touch that focuses is a scroll as often as a tap: until the field has the focus, it opens nothing.
  if (!active && open) setOpen(false);
  if (!active && draft !== null && draft !== kept) setDraft(null);
  // A closed list has no cursor, whatever closed it.
  if (!open && activeKey !== null) setActiveKey(null);
  return { draft, open, active, activeKey, setDraft, setOpen, setFocused, setActiveKey };
}

/** The rows of an open list. The selected option's own name is not a search: the whole list is offered. */
function rowsFor({ options, onCreate, createOptionLabel }: RulesProps, text: string, label: string): OfferedRow[] {
  return offeredRows(options, text === label ? '' : text, onCreate && createOptionLabel);
}

/** The row under the cursor: the one a key or the mouse went to, else the value's. */
function cursorOf(rows: OfferedRow[], activeKey: string | null, selected: CreatableSelectOption | null): number {
  const cursor = rows.findIndex((row) => row.key === activeKey);
  return cursor === -1 ? rows.findIndex((row) => row.option !== undefined && row.option === selected) : cursor;
}

/** WHAT THE FIELD SHOWS AND WHAT ITS LIST OFFERS: MUI `Autocomplete`'s rules for a value that must be an option. */
export function useCreatableSelect(props: RulesProps): CreatableSelectRules {
  const selected = props.options.find((option) => option.value === props.value) ?? null;
  const selectedValue = selected === null ? null : selected.value;
  const label = selected === null ? '' : selected.label;
  const { creating, kept, create, forget } = useCreate(props.onCreate);
  const field = useFieldState(selectedValue, props.disabled, kept);
  const { draft, open, activeKey, setDraft, setOpen, setFocused, setActiveKey } = field;

  const text = draft ?? label;
  const rows = open ? rowsFor(props, text, label) : [];
  const activeIndex = cursorOf(rows, activeKey, selected);

  const goTo = (index: number): void => setActiveKey(rows[index]?.key ?? null);
  const edit = (next: string): void => {
    setDraft(next);
    forget();
  };
  const change = (next: string | null): void => {
    if (next !== selectedValue) props.onChange(next);
  };
  return {
    text,
    selected,
    rows,
    activeIndex,
    open,
    focused: field.active,
    creating,
    setOpen,
    type: (next) => {
      edit(next);
      setActiveKey(null);
      if (next === '') change(null);
      else setOpen(true);
    },
    clear: () => {
      edit('');
      change(null);
    },
    pick: (row) => {
      if (row === undefined || (row.creates !== undefined && creating)) return;
      if (row.option !== undefined) {
        edit(row.option.label);
        change(row.option.value);
      } else if (row.creates !== undefined) {
        void create(row.creates, text);
      }
      setOpen(false);
    },
    highlight: goTo,
    move: (key) => {
      if (!open) {
        if (opensList(key)) setOpen(true);
        return opensList(key);
      }
      const next = rowAfter(key, activeIndex, rows.length);
      if (next !== null) goTo(next);
      return next !== null;
    },
    focus: () => {
      setFocused(true);
      // A finger asks for the list with the same touch that brings the keyboard; Tab alone does not, as on the web.
      if (Platform.OS !== 'web') setOpen(true);
    },
    blur: () => setFocused(false),
  };
}
