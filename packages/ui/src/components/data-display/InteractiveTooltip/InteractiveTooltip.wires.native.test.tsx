/**
 * What the native `InteractiveTooltip` hands to its `ScrollView`, recorded because
 * react-native-web has no keyboard for `keyboardShouldPersistTaps` to act on.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InteractiveTooltip, type InteractiveTooltipProps } from './index.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { tooltipSize } from '../Tooltip/Tooltip.metrics';

const scrollView = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { forwardRef, createElement } = await import('react');
  const ScrollView = forwardRef<unknown, Record<string, unknown>>(function ScrollView(props, ref) {
    scrollView(props);
    return createElement(actual.ScrollView as React.ElementType, { ...props, ref });
  });
  return { ...actual, ScrollView };
});

let layout: LaidOut;
beforeEach(() => {
  scrollView.mockClear();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

function open(props: Partial<InteractiveTooltipProps> = {}): void {
  render(
    <InteractiveTooltip dataTestId="tip" hoverContent="95,2%" pinnedContent="60 erros" {...props}>
      <Text>Terça</Text>
    </InteractiveTooltip>,
  );
  fireEvent.click(screen.getByTestId('tip-trigger'));
}

describe('InteractiveTooltip (native), what it hands to its parts', () => {
  // 568 less 16 at each end, less the border of the variants that draw one.
  it.each([['default', 536], ['dark', 534]] as const)(
    'gives the first tap to the content of the %s variant, which scrolls past %i',
    (variant, maxHeight) => {
      open({ variant });
      const style = expect.objectContaining({ maxHeight }) as unknown;
      expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ keyboardShouldPersistTaps: 'handled', style }));
    },
  );

  it.each(['sm', 'lg'] as const)('pads its content by the size, %s', (size) => {
    open({ size });
    const { paddingX, paddingY } = tooltipSize(size);
    const padding = { paddingHorizontal: paddingX, paddingVertical: paddingY };
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ contentContainerStyle: padding }));
  });
});
