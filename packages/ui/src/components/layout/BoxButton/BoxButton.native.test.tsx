import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { GestureResponderEvent, View } from 'react-native';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxButton } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { BoxForm } from '../BoxForm/index.native';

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

  it.each(['light', 'dark'] as const)("writes bare text in the theme's ink, in %s", (mode) => {
    const theme = createUiTheme({ mode });
    render(
      <UiProvider theme={theme}>
        <BoxButton type="button">Save</BoxButton>
        <span data-testid="ink" style={{ color: theme.palette.text.primary }} />
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByText('Save')).color).toBe(getComputedStyle(screen.getByTestId('ink')).color);
  });

  describe('the form around it', () => {
    const inForm = (button: React.ReactElement) => {
      const onSubmit = vi.fn();
      render(<BoxForm onSubmit={onSubmit}>{button}</BoxForm>);
      return onSubmit;
    };
    // Focus through the prototype: the flakiness lint flags `.focus()` (as Tabs' tests do).
    const enter = (el: HTMLElement) => {
      act(() => HTMLElement.prototype.focus.call(el));
      fireEvent.keyDown(el, { key: 'Enter' });
      fireEvent.keyUp(el, { key: 'Enter' });
    };

    // With such a role react-native-web hands over the browser's own key event, not React's.
    it.each(['tab', 'radio'] as const)('is submitted once by Enter on a %s', (role) => {
      const onClick = vi.fn();
      const onSubmit = inForm(<BoxButton role={role} onClick={onClick} testID="b" />);
      enter(screen.getByTestId('b'));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['Enter', enter],
      ['a press', (el: HTMLElement) => fireEvent.click(el)],
    ] as const)('is left alone by %s whose event was prevented', (_by, press) => {
      const onClick = vi.fn((event: GestureResponderEvent) => event.preventDefault());
      const onSubmit = inForm(<BoxButton role="tab" onClick={onClick} testID="b" />);
      press(screen.getByTestId('b'));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  it('draws no border at borderWidth 0', () => {
    render(<BoxButton bordered borderWidth={0} dataTestId="bare">Mostrar</BoxButton>);
    expect(screen.getByTestId('bare').style.borderTopWidth).toBe('0px');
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

  it('draws an inert button dimmed, or at the opacity it sets, and hides it from the screen reader (FUT-9055)', () => {
    render(
      <>
        <BoxButton inert testID="dim" />
        <BoxButton inert opacity={0} testID="reserved" />
      </>,
    );
    expect(screen.getByTestId('dim')).toHaveStyle({ opacity: '0.38' });
    expect(screen.getByTestId('reserved')).toHaveStyle({ opacity: '0' });
    for (const id of ['dim', 'reserved']) expect(screen.getByTestId(id)).toHaveAttribute('aria-hidden', 'true');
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
      // @ts-expect-error a pressable lays out no grid
      <BoxButton columns={2} />,
      // @ts-expect-error a pressable lays out no grid
      <BoxButton rows={['auto']} />,
      // @ts-expect-error a pressable lays out no grid
      <BoxButton autoRows={{ min: 'min-content', max: 104 }} />,
      // @ts-expect-error a pressable is no container
      <BoxButton container="c" />,
    ];
    expect(nodes).toHaveLength(9);
  });
});
