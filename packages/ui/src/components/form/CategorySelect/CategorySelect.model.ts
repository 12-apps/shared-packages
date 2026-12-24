import { categoryPath } from './category-tree';
import type { CategoryGroup, CategorySelectProps } from './CategorySelect.types';

// What both renderers read from the props: no MUI and no react-native in here.

/** The applied selection, always as an array — the two modes differ in shape. */
export function appliedIds(props: CategorySelectProps): string[] {
  if (props.mode === 'single') return props.value ? [props.value] : [];
  return props.value;
}

/** True when the draft differs from what is already applied. */
export function draftChanged(draft: ReadonlySet<string>, applied: readonly string[]): boolean {
  return draft.size !== applied.length || applied.some((id) => !draft.has(id));
}

/**
 * "Pai › Filha" for a chosen id, so the trigger carries its context once the
 * panel has closed over it. The whole path, at whatever depth the row sits.
 */
export function singleLabel(groups: CategoryGroup[], value: string | null): string | undefined {
  if (!value) return undefined;
  return categoryPath(groups, value)?.join(' › ');
}

/** The optional props, resolved once so the component body stays branch-free. */
interface ResolvedConfig {
  single: boolean;
  placeholder: string;
  disabled: boolean;
  loading: boolean;
  fullWidth: boolean;
  showCounts: boolean;
  allowParentSelection: boolean;
  clearable: boolean;
  dataTestId: string;
}

export function resolveConfig(props: CategorySelectProps): ResolvedConfig {
  const single = props.mode === 'single';
  return {
    single,
    placeholder: props.placeholder ?? (single ? props.copy.placeholderSingle : props.copy.placeholderMulti),
    disabled: props.disabled ?? false,
    loading: props.loading ?? false,
    fullWidth: props.fullWidth ?? false,
    showCounts: props.showCounts ?? false,
    allowParentSelection: props.allowParentSelection ?? false,
    clearable: props.clearable ?? true,
    dataTestId: props.dataTestId ?? 'category-select',
  };
}
