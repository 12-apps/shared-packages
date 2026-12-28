/** What the native `ContextMenu` hands to a `View` and react-native-web drops without a trace. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { expect, it, vi } from 'vitest';

import { ContextMenu } from './index.native';

const view = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const View = React.forwardRef<unknown, Record<string, unknown>>(function View(props, ref) {
    view(props);
    return React.createElement(actual.View as React.ElementType, { ...props, ref });
  });
  return { ...actual, View };
});

it.each([
  ['one stop for a screen reader around words', 'Hold here', true],
  ['no stop around controls, which it would hide', [<TextInput key="a" />, <TextInput key="b" />], false],
])('makes the box of its own %s', (_name, children, accessible) => {
  render(<ContextMenu items={[]} triggerStyle={{ width: 77 }}>{children}</ContextMenu>);
  const boxes = view.mock.calls.map(([props]) => props).filter((props) => (props.style as { width?: number } | undefined)?.width === 77);
  expect(boxes.at(-1)).toMatchObject({ accessible });
});

it('closes on the escape gesture of a screen reader, which has no Back button on iOS', async () => {
  const onClose = vi.fn();
  render(<ContextMenu items={[{ id: 'edit', label: 'Edit' }]} onClose={onClose}>Hold here</ContextMenu>);
  fireEvent.contextMenu(screen.getByText('Hold here'));
  await screen.findByRole('menu');
  const paper = view.mock.calls.map(([props]) => props).filter(({ role }) => role === 'menu').at(-1);
  act(() => (paper?.['onAccessibilityEscape'] as () => void)());
  expect(onClose).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
});
