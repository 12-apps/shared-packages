import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { CategorySelect } from './index.native';
import { PT_BR_CATEGORY_SELECT_COPY as copy } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';

describe('CategorySelect inputRef (native)', () => {
  it('focuses the trigger, and not while it is disabled', async () => {
    const handle = React.createRef<Focusable>();
    const picker = (disabled: boolean) => (
      <UiProvider>
        <CategorySelect copy={copy} mode="single" options={[]} value={null} onChange={vi.fn()} disabled={disabled} dataTestId="category" inputRef={handle} />
      </UiProvider>
    );
    const { rerender } = render(picker(true));
    act(() => handle.current?.focus());
    await waitFor(() => expect(document.body).toHaveFocus());
    rerender(picker(false));
    act(() => handle.current?.focus());
    await waitFor(() => expect(screen.getByTestId('category-trigger')).toHaveFocus());
  });
});
