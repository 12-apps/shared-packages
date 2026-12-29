/** What `ModalLayer` hands React Native's `Modal` on a device, where a press does not bubble and `onClick` is no prop. */
import { render } from '@testing-library/react';
import * as React from 'react';
import { Modal, Text } from 'react-native';
import { expect, it, vi } from 'vitest';

import { ModalLayer } from './modal-layer.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: { ...actual.Platform, OS: 'ios' },
    Modal: vi.fn(({ children }: { children: React.ReactNode }) => children),
  };
});

it('ModalLayer (native) hands a device no click to answer', () => {
  render(
    <ModalLayer open backdrop={null} layerStyle={null} liftStyle={() => null}>
      <Text>Corpo</Text>
    </ModalLayer>,
  );
  const [props] = vi.mocked(Modal as unknown as (props: object) => null).mock.calls[0] ?? [];
  expect(Object.keys(props ?? {}).sort()).toEqual(['children', 'onRequestClose', 'onShow', 'transparent', 'visible']);
});
