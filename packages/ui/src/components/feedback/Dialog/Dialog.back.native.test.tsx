import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Dialog } from './Dialog.native';
import { DialogContent } from './DialogParts.native';
import { pressWithMouse } from '../../../__tests__/press.native';

// react-native-web routes Escape (and a device its Back) through `Modal`'s
// `onRequestClose`, and listens for `keyup` on the document.
const escape = (): void => {
  fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
};

describe('Dialog (native) onRequestBack', () => {
  it('closes a persistent dialog on Back and Escape alone, never on its backdrop', () => {
    // SequenceResolver's case: the web keeps Escape over a persistent paper whose veil does nothing.
    const onClose = vi.fn();
    const onRequestBack = vi.fn();
    render(
      <Dialog open persistent onClose={onClose} onRequestBack={onRequestBack} dataTestId="kept">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    pressWithMouse(screen.getByTestId('kept-backdrop'));
    expect(onRequestBack).not.toHaveBeenCalled();
    escape();
    expect(onRequestBack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves a dialog without it as it was: Back and Escape follow the backdrop', () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} dataTestId="plain">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
    pressWithMouse(screen.getByTestId('plain-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('takes Back over a non-persistent backdrop too, leaving the backdrop its onClose', () => {
    const onClose = vi.fn();
    const onRequestBack = vi.fn();
    render(
      <Dialog open onClose={onClose} onRequestBack={onRequestBack} dataTestId="split">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    escape();
    expect(onRequestBack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    pressWithMouse(screen.getByTestId('split-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
