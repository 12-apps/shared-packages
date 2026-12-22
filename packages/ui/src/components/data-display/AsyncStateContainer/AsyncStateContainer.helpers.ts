import type * as React from 'react';

/** What the container is showing; both renderers publish it as `data-state`. */
export type AsyncState = 'loading' | 'error' | 'empty' | 'success';

export const errorMessageOf = (error: unknown): string => {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return 'An unexpected error occurred';
};

// Each state takes a ready-made node, else a render function, else the default.
export const pickNode = (
  node: React.ReactNode,
  render: (() => React.ReactNode) | undefined,
  fallback: React.ReactNode,
): React.ReactNode => node || render?.() || fallback;
