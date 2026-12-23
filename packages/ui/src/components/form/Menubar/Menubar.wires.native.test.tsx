/** What the native `Menubar` hands to its scroller: react-native-web has no keyboard for `keyboardShouldPersistTaps` to act on. */
import { render } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { expect, it, vi } from 'vitest';

import { Menubar } from './index.native';

const scrollView = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const ScrollView = React.forwardRef<unknown, Record<string, unknown>>(function ScrollView(props, ref) {
    scrollView(props);
    return React.createElement(actual.ScrollView as React.ElementType, { ...props, ref });
  });
  return { ...actual, ScrollView };
});

it('gives the first tap to its buttons while the keyboard of a field in it is up', () => {
  render(<Menubar ariaLabel="Main" items={[]} endContent={<TextInput aria-label="Search" />} />);
  expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ keyboardShouldPersistTaps: 'handled' }));
});
