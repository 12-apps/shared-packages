import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Box } from './Box';

const meta: Meta<typeof Box> = { title: 'Zz/Rtl', component: Box };
export default meta;
type Story = StoryObj<typeof Box>;
type Any = Record<string, unknown>;
const B = Box as unknown as React.ComponentType<Any>;

const CASES: Array<[string, Any, Any]> = [
  ['a', { pl: 1, pr: 2 }, { paddingInlineStart: 24 }],
  ['a2', { pl: 1, pr: 2 }, { paddingStart: 24 }],
  ['b', { pl: 1, pr: 2 }, { paddingInlineEnd: 24 }],
  ['b2', { pl: 1, pr: 2 }, { paddingEnd: 24 }],
  ['c-p', { p: 1 }, { paddingLeft: 4, paddingInlineEnd: 12 }],
  ['c-px', { px: 1 }, { paddingLeft: 4, paddingInlineEnd: 12 }],
  ['c-plpr', { pl: 1, pr: 2 }, { paddingLeft: 4, paddingInlineEnd: 12 }],
  ['s24', { p: 1 }, { padding: '24px' }],
];
export const Cases: Story = {
  render: () => (
    <B direction="column">
      {(['ltr', 'rtl'] as const).map((dir) => (
        <B key={dir} dir={dir} direction="column">
          {CASES.map(([name, props, style]) => (
            <B key={name} scroll direction="column" width={160} height={60} {...props} style={style} dataTestId={`m|${dir}|${name}`}>
              <B height={8} bg="primary" />
            </B>
          ))}
        </B>
      ))}
    </B>
  ),
};
