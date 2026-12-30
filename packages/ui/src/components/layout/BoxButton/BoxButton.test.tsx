import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxButton, type BoxButtonProps } from './index';

describe('BoxButton (web)', () => {
  it('is a button named by its content or its label', () => {
    const onClick = vi.fn();
    render(
      <>
        <BoxButton type="button" onClick={onClick}>Save</BoxButton>
        <BoxButton type="button" aria-label="Close" onClick={onClick}>x</BoxButton>
      </>,
    );
    const save = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(save);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('does nothing while disabled', () => {
    const onClick = vi.fn();
    render(<BoxButton type="button" disabled onClick={onClick}>Save</BoxButton>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('says its toggle and disclosure states', () => {
    render(<BoxButton type="button" aria-pressed aria-expanded={false}>Bold</BoxButton>);
    expect(screen.getByRole('button', { name: 'Bold', pressed: true, expanded: false })).toBeInTheDocument();
  });

  it('takes off the border the browser gives a button, at borderWidth 0', () => {
    render(<BoxButton bordered borderWidth={0} dataTestId="bare">Mostrar</BoxButton>);
    const { borderTopWidth, borderRightWidth, borderBottomWidth, borderLeftWidth } = getComputedStyle(screen.getByTestId('bare'));
    expect([borderTopWidth, borderRightWidth, borderBottomWidth, borderLeftWidth]).toEqual(['0px', '0px', '0px', '0px']);
  });

  it('gives its ref the button', () => {
    const ref = React.createRef<HTMLButtonElement>();
    render(<BoxButton ref={ref} dataTestId="b" />);
    expect(ref.current).toBe(screen.getByTestId('b'));
    expect(ref.current?.tagName).toBe('BUTTON');
  });

  it('types the shapes the screens write', () => {
    const box = React.createRef<HTMLButtonElement>();
    const annotated = (event: React.MouseEvent<HTMLElement>): void => void event;
    const structural = (event: { currentTarget: HTMLElement }): void => void event;
    const key = (event: React.KeyboardEvent<HTMLElement>): void => void event;
    const nodes = [
      <BoxButton
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<HTMLButtonElement | null>();
        }}
        onClick={(event) => {
          expectTypeOf(event).toEqualTypeOf<React.MouseEvent<HTMLButtonElement, MouseEvent>>();
        }}
        onKeyDown={(event) => event.preventDefault()}
        onFocus={(event) => expectTypeOf(event.currentTarget).toEqualTypeOf<HTMLButtonElement & EventTarget>()}
        sx={{ p: 1 }}
      />,
      <BoxButton ref={(node: HTMLElement | null) => void node} onClick={annotated} onKeyDown={key} />,
      <BoxButton ref={box} onClick={structural} type="submit" form="address" name="go" value="1" />,
      // @ts-expect-error a button has no source
      <BoxButton src="/a.png" />,
      // @ts-expect-error the element is the component's own
      <BoxButton component="div" />,
      // @ts-expect-error `type` is the button's
      <BoxButton type="color" />,
    ];
    expect(nodes).toHaveLength(6);
    const slot: React.ComponentType<BoxButtonProps> = BoxButton;
    expect(slot).toBe(BoxButton);
    expectTypeOf<React.ComponentProps<typeof BoxButton>['type']>().toEqualTypeOf<'button' | 'submit' | 'reset' | undefined>();
  });
});
