import { render } from '@testing-library/react';
import * as React from 'react';
import type { View as NativeView, ViewProps } from 'react-native';
import { expect, it, vi } from 'vitest';

import { FieldShell } from './field-shell.native';

/** react-native-web drops `collapsable`, and jsdom lays nothing out: only the props the view was given can tell. */
const views = vi.fn<(props: ViewProps) => void>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const View = React.forwardRef<unknown, ViewProps>(function View(props, ref) {
    views(props);
    return React.createElement(actual.View as React.ElementType, { ...props, ref });
  });
  return { ...actual, View };
});

it('keeps the view a field is measured by on Android, and asks for a look when it is laid out', () => {
  const look = vi.fn();
  render(<FieldShell shell={{ ref: React.createRef<NativeView>(), look }}>{null}</FieldShell>);
  const shell = views.mock.calls[0]![0];
  expect(shell.collapsable).toBe(false);
  expect(look).not.toHaveBeenCalled();
  shell.onLayout?.({} as never);
  expect(look).toHaveBeenCalledTimes(1);
});
