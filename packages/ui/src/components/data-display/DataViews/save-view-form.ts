"use client";

/**
 * The "Salvar visão" form's state and submit, shared by the web modal and the
 * native one (FUT-7936), so the two never disagree on what can be saved or on
 * what a refused save shows.
 */
import { useState } from "react";

import { useDataViewsCopy } from "./data-views-copy-context";
import type { SavedViewSummary } from "./data-views-types";
import type { SaveViewPayload } from "./save-view-payload";

export interface SaveViewFormState {
  name: string;
  description: string;
  pinned: boolean;
  shared: boolean;
  isDefault: boolean;
  canSave: boolean;
  error: string | null;
  setName: (value: string) => void;
  setDescription: (value: string) => void;
  setPinned: (value: boolean) => void;
  setShared: (value: boolean) => void;
  setIsDefault: (value: boolean) => void;
  submit: () => Promise<void>;
}

/** The initial form values, seeded from an edited view (or blank for create). */
export function seedForm(editing: SavedViewSummary | null | undefined): SaveViewPayload {
  if (!editing) {
    return { name: "", description: "", pinned: false, shared: false, isDefault: false };
  }
  return {
    name: editing.name,
    description: editing.description ?? "",
    pinned: editing.pinned,
    shared: editing.shared,
    isDefault: editing.isDefault,
  };
}

/** Local form state + submit for the save modal, seeded from an edited view. */
export function useSaveViewForm(
  editing: SavedViewSummary | null | undefined,
  onSave: (payload: SaveViewPayload) => Promise<void> | void,
): SaveViewFormState {
  const copy = useDataViewsCopy();
  const initial = seedForm(editing);
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [pinned, setPinned] = useState(initial.pinned);
  const [shared, setShared] = useState(initial.shared);
  const [isDefault, setIsDefault] = useState(initial.isDefault);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSave = name.trim().length > 0 && !saving;

  async function submit(): Promise<void> {
    setSaving(true);
    setError(null);
    // A rejected save (e.g. duplicate name) is caught here so the modal stays
    // open and shows the reason; the finally always re-enables the button.
    try {
      await onSave({ name: name.trim(), description: description.trim(), shared, pinned, isDefault });
    } catch (cause) {
      // An Error with no message is no reason either: an empty line would
      // leave the dialog open with nothing said (the controller's `||`, FUT-7936).
      setError(cause instanceof Error && cause.message ? cause.message : copy.saveView.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  return {
    name,
    description,
    pinned,
    shared,
    isDefault,
    canSave,
    error,
    setName,
    setDescription,
    setPinned,
    setShared,
    setIsDefault,
    submit,
  };
}
