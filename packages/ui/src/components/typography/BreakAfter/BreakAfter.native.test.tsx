import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BreakAfter } from './index.native';
import { Text } from '../Text/Text.native';

describe('BreakAfter (native)', () => {
  it('is the text itself, with no character added to it', () => {
    render(
      <Text testID="operation">
        <BreakAfter text="webhook.charge.refunded" after="." />
      </Text>,
    );
    expect(screen.getByTestId('operation').textContent).toBe('webhook.charge.refunded');
  });
});
