import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TopLayer } from './TopLayer.native';
import { Popover } from '../../data-display/Popover/Popover.native';
import { Select } from '../../form/Select/Select.native';
import { PortalContext } from '../Portal/portal-store.native';

/**
 * VOICEOVER'S TWO-FINGER SCRUB, iOS's only way out of a layer without a control
 * for it. react-native-web drops `onAccessibilityEscape` without a trace, so only
 * the props the layer's `View` was given can tell.
 */
const views = vi.fn<(props: Record<string, unknown>) => void>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const View = React.forwardRef<unknown, Record<string, unknown>>(function View(props, ref) {
    views(props);
    return React.createElement(actual.View as React.ElementType, { ...props, ref });
  });
  return { ...actual, View };
});

beforeEach(() => {
  views.mockClear();
});

/** What the scrub calls on the layer with this id: `undefined` when it calls nothing. */
function scrubOf(testID: string): (() => void) | undefined {
  const layer = views.mock.calls.map(([props]) => props).filter((props) => props.testID === testID);
  expect(layer.length).toBeGreaterThan(0);
  return layer.at(-1)?.onAccessibilityEscape as (() => void) | undefined;
}

describe("the screen reader's way out (native)", () => {
  it('closes the layer, once', () => {
    const onClose = vi.fn();
    render(<TopLayer open onClose={onClose} label="Câmera" dataTestId="layer"><Text>x</Text></TopLayer>);
    scrubOf('layer')?.();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls nothing on a layer that Escape must not close', () => {
    const onClose = vi.fn();
    render(
      <TopLayer open onClose={onClose} label="Câmera" dataTestId="layer" closeOnEscape={false}>
        <Text>x</Text>
      </TopLayer>,
    );
    expect(scrubOf('layer')).toBeUndefined();
  });

  it('reaches a layer with no id, whose view a device would otherwise leave out of its tree', () => {
    const onClose = vi.fn();
    render(<TopLayer open onClose={onClose} label="Câmera"><Text>x</Text></TopLayer>);
    const layer = views.mock.calls.map(([props]) => props).find((props) => props.onAccessibilityEscape !== undefined);
    expect(layer).toMatchObject({ collapsable: false });
    (layer?.onAccessibilityEscape as () => void)();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes what is open over the layer first, and the layer on the next one', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    function Floating(): null {
      const host = React.useContext(PortalContext);
      React.useEffect(() => {
        const remove = host?.addDismisser(() => {
          remove?.();
          onDismiss();
        });
        return remove;
      }, [host]);
      return null;
    }
    render(<TopLayer open onClose={onClose} label="Câmera" dataTestId="layer"><Floating /></TopLayer>);
    scrubOf('layer')?.();
    expect([onDismiss.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 0]);
    scrubOf('layer')?.();
    expect([onDismiss.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 1]);
  });

  it('closes a popover, once', () => {
    const onClose = vi.fn();
    render(<Popover open anchorEl={null} onClose={onClose} testID="pop"><Text>x</Text></Popover>);
    scrubOf('pop')?.();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes a select's open list, once, with nothing picked", () => {
    const onClose = vi.fn();
    const onChange = vi.fn();
    render(
      <Select dataTestId="s" options={[{ value: 'a', label: 'Alfa' }]} onClose={onClose} onChange={onChange} />,
    );
    fireEvent.click(screen.getByTestId('s-select'));
    expect(screen.getByRole('listbox')).toBeTruthy();
    act(() => scrubOf('s-select-list')?.());
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });
});
