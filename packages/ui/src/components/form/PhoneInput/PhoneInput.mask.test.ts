import { describe, expect, it } from 'vitest';

import { maskAsYouType } from './PhoneInput.mask';

/** FUT-9118: the web PhoneInput's mask while typing, and where it leaves the caret. */
describe('maskAsYouType', () => {
  it('masks what is typed at the end and keeps the caret at the end', () => {
    expect(maskAsYouType('11987', 5, 'BR')).toEqual({ text: '(11) 987', caret: 8 });
    expect(maskAsYouType('(11) 98765-43210', 16, 'BR')?.text).not.toBe('(11) 98765-43210');
  });

  it('keeps the caret beside the same digit after an edit in the middle', () => {
    // An 8 typed after the 9 of "(11) 975-4321": the dash moves, the caret stays after the 8.
    expect(maskAsYouType('(11) 9875-4321', 7, 'BR')).toEqual({ text: '(11) 98754-321', caret: 7 });
  });

  it('leaves a backspace where it was rather than jumping to the end', () => {
    // Backspace removed the 7 of "(11) 98765-4321", the caret after the 6.
    expect(maskAsYouType('(11) 9865-4321', 8, 'BR', 'deleteContentBackward')).toEqual({
      text: '(11) 98654-321',
      caret: 8,
    });
    // The same text typed at the end goes to the end.
    expect(maskAsYouType('(11) 9865-4321', 14, 'BR')?.caret).toBe(14);
  });

  it('moves a forward delete past the punctuation, so the next Delete reaches a digit', () => {
    // Delete removed the 5 before the dash of "(11) 98765-4321": caret after the 6.
    const masked = maskAsYouType('(11) 9876-4321', 9, 'BR', 'deleteContentForward');
    expect(masked?.text).toBe('(11) 98764-321');
    expect(masked?.caret).toBe(9);
    // Caret on a space after "(11)": it skips to the next digit.
    expect(maskAsYouType('(11 98765-4321', 3, 'BR', 'deleteContentForward')?.caret).toBe(5);
  });

  it('leaves text that is not a phone number, or is already masked, alone', () => {
    expect(maskAsYouType('abc', 3, 'BR')).toBeUndefined();
    expect(maskAsYouType('(11) 98765-4321', 15, 'BR')).toBeUndefined();
  });
});
