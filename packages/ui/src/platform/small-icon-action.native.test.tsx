import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SMALL_ICON_ACTION_REACH, SmallIconAction, type SmallIconActionProps } from './small-icon-action.native';
import FormatBold from '../icons/glyphs/FormatBold';

/** THE NATIVE SMALL ICON ACTION (FUT-7866): the one `IconButton size="small"` both editors' toolbars draw. */
function setup(props: Partial<SmallIconActionProps> = {}) {
  const onPress = vi.fn();
  render(<SmallIconAction glyph={FormatBold} label="Negrito" testID="action" onPress={onPress} ink="rgb(1, 2, 3)" {...props} />);
  const box = screen.getByTestId('action');
  const round = box.firstElementChild as HTMLElement;
  return { onPress, box, round };
}

const boxOf = (): HTMLElement => screen.getByTestId('action');
const roundOf = (): HTMLElement => boxOf().firstElementChild as HTMLElement;

describe('SmallIconAction (native)', () => {
  it('is a named button in a 40dp box, its round 30 wide, reaching 5 past it on each side', () => {
    const { box, round, onPress } = setup();
    expect(screen.getByRole('button', { name: 'Negrito' })).toBe(box);
    expect([getComputedStyle(box).width, getComputedStyle(box).height]).toEqual(['40px', '40px']);
    expect(getComputedStyle(round).paddingTop).toBe('5px');
    expect(SMALL_ICON_ACTION_REACH).toBe(5);
    fireEvent.click(box);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('draws the glyph in the ink it is given, and the ground a toggle that is on asks for', () => {
    setup({ ground: 'rgb(9, 8, 7)', pressed: true });
    expect(roundOf().style.backgroundColor).toBe('rgb(9, 8, 7)');
    expect(roundOf().querySelector('path')?.getAttribute('fill')).toBe('rgb(1, 2, 3)');
    expect(screen.getByTestId('action').getAttribute('aria-pressed')).toBe('true');
  });

  it('says nothing of a pressed state for an action, and nothing of disabled while enabled', () => {
    setup();
    expect(boxOf().hasAttribute('aria-pressed')).toBe(false);
    expect(boxOf().hasAttribute('aria-disabled')).toBe(false);
    expect(roundOf().style.backgroundColor).toBe('');
  });

  it('when disabled, says so and does nothing on a press', () => {
    const { onPress } = setup({ disabled: true });
    expect(boxOf().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(boxOf());
    expect(onPress).not.toHaveBeenCalled();
  });

  it('rings the round, in the primary colour, while focused from the keyboard', () => {
    const { box, round } = setup();
    expect(round.style.outlineWidth).toBe('0px');
    vi.spyOn(box, 'matches').mockReturnValue(true);
    fireEvent.focusIn(box);
    expect(round.style.outlineWidth).toBe('2px');
    expect(round.style.outlineColor).not.toBe('');
  });
});
