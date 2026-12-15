/**
 * `@12-apps/rbac/react/labels`: the label composer alone, for a screen that
 * runs on every device.
 *
 * `@12-apps/rbac/react` also ships the packaged admin screens, which are MUI
 * and reach the DOM, so a React Native bundle cannot take that entry. A host
 * that names a role or a permission outside those screens (a role pill, a
 * device's operator line) needs only `createRbacLabels`, and that is plain
 * TypeScript over the vocabulary the catalog composes: this entry re-exports
 * exactly it, and its `exports` entry carries a `react-native` condition that
 * names the same build, because there is nothing platform-specific to swap.
 *
 * It is the SAME function as `@12-apps/rbac/react`'s, not a copy: tsup's
 * `splitting` emits `labels.ts` as one chunk both entries import.
 * `__tests__/labels-entry.test.ts` holds the identity, the answers, and a
 * closure that imports no package at all.
 */
export { createRbacLabels, type RbacLabels } from './labels';
export type { RbacLabelVocabulary } from '../core/contribution';
