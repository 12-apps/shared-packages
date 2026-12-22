import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { GestureResponderEvent, View } from 'react-native';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxButton } from './index.native';

describe('BoxButton (native)', () => {
  it('is a pressable laid out by the box props, with no look of its own', () => {
    const onClick = vi.fn();
    const onPress = vi.fn();
    render(
      <>
        <BoxButton type="button" aria-label="Close" onClick={onClick} onPress={onPress} direction="row" p={1} bordered="top" dataTestId="b">x</BoxButton>
        <BoxButton type="button" dataTestId="bare" />
      </>,
    );
    const button = screen.getByRole('button', { name: 'Close' });
    expect(button).toBe(screen.getByTestId('b'));
    expect(button).toHaveStyle({ flexDirection: 'row', paddingTop: '8px', borderTopWidth: '1px' });
    expect(screen.getByTestId('bare')).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0)', paddingTop: '0px', opacity: '' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('draws bare text as text', () => {
    render(<BoxButton type="button">Save</BoxButton>);
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByText('Save')).not.toBe(screen.getByRole('button'));
  });

  it('is announced as disabled and does nothing then, disabled or inert', () => {
    const onClick = vi.fn();
    render(
      <>
        <BoxButton disabled onClick={onClick} testID="off" />
        <BoxButton inert onClick={onClick} testID="inert" />
      </>,
    );
    for (const id of ['off', 'inert']) {
      expect(screen.getByTestId(id)).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(screen.getByTestId(id));
    }
    expect(onClick).not.toHaveBeenCalled();
  });

  it('says a toggle as selected, the state react-native reads, unless the caller says its own', () => {
    render(
      <>
        <BoxButton aria-pressed testID="on" />
        <BoxButton aria-pressed={false} aria-expanded testID="off" />
        <BoxButton aria-pressed aria-selected={false} testID="own" />
        <BoxButton testID="plain" />
      </>,
    );
    expect(screen.getByTestId('on')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('off')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('off')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('own')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('plain')).not.toHaveAttribute('aria-selected');
  });

  it("takes the caller's role by either name, and stays a button with none", () => {
    render(
      <>
        <BoxButton role="tab" testID="role" />
        <BoxButton accessibilityRole="menuitem" testID="old" />
        <BoxButton role={undefined} accessibilityRole={undefined} testID="none" />
      </>,
    );
    expect(screen.getByTestId('role')).toHaveAttribute('role', 'tab');
    expect(screen.getByTestId('old')).toHaveAttribute('role', 'menuitem');
    expect(screen.getByTestId('none')).toHaveAttribute('role', 'button');
  });

  it('types the shapes a shared screen writes', () => {
    const nodes = [
      <BoxButton
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<View | null>();
        }}
        onClick={(event) => {
          expectTypeOf(event).toEqualTypeOf<GestureResponderEvent>();
        }}
        onPress={(event) => {
          expectTypeOf(event).toEqualTypeOf<GestureResponderEvent>();
        }}
        aria-haspopup="menu"
      />,
      <BoxButton ref={React.createRef<View>()} onClick={() => undefined} />,
      // @ts-expect-error `sx` is the web's
      <BoxButton sx={{ p: 1 }} />,
      // @ts-expect-error a device has no form reset
      <BoxButton type="reset" />,
      // @ts-expect-error a pressable is no scroller
      <BoxButton scroll="y" />,
    ];
    expect(nodes).toHaveLength(5);
  });
});
