import { render, screen } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { ModalStackProvider, StackedModal, StackedModalWithFooter } from './StackedModal.native';
import { pressWithMouse } from '../../../__tests__/press.native';
import {
  KEYBOARD_TOP,
  NineFields,
  PHONE,
  fieldLabel,
  focusField,
  inSight,
  phone,
  roomBecomes,
  scrollerOf,
  standBody,
  styleLength,
  type Phone,
} from '../../../__tests__/soft-keyboard';
import { Button } from '../../form/Button/index.native';

/**
 * THE NATIVE `StackedModal` WITH THE KEYBOARD UP (FUT-8660).
 *
 * The panel is as tall as the window, so the keyboard covers its foot: the
 * overlay gives that room up as padding, the body is laid out in what is left
 * and brings the focused field into it, and the pinned bar stands above the
 * keyboard.
 */
/** A 390x844 phone for this test alone, put back when it ends. */
function phoneForTest(): Phone {
  const made = phone();
  onTestFinished(() => made.undo());
  return made;
}

const PANEL = { open: true, onClose: () => undefined, navigationTitle: 'Cadastro', backLabel: 'Voltar', closeLabel: 'Fechar' };

/** The overlay the paper `dataTestId` stands in, laid out over the whole window. */
async function overlayOf(device: Phone, dataTestId: string): Promise<HTMLElement> {
  const overlay = screen.getByTestId(dataTestId).parentElement as HTMLElement;
  await device.layOut(overlay, { height: PHONE.height });
  return overlay;
}

/** Where the overlay's room ends once it has given up what the keyboard covers. */
const footOf = (overlay: HTMLElement): number => PHONE.height - styleLength(overlay, 'paddingBottom', 0);

describe('StackedModal (native): the keyboard', () => {
  it('leaves the focused field in sight, the ninth of nine fields focused', async () => {
    const device = phoneForTest();
    render(
      <ModalStackProvider>
        <StackedModal {...PANEL} dataTestId="s">
          <NineFields />
        </StackedModal>
      </ModalStackProvider>,
    );
    const overlay = await overlayOf(device, 's');
    const body = standBody(scrollerOf(screen.getByRole('textbox', { name: fieldLabel(9) })), { top: 64, height: 720, length: 1000 });
    await device.layOut(body.node, { height: body.height });
    const ninth = await focusField(9, body, 640);

    device.showKeyboard();
    await roomBecomes(device, body, Math.min(body.height, footOf(overlay) - body.top));

    expect(inSight(ninth, body)).toBe(true);
  });

  it('keeps the pinned bar above the keyboard', async () => {
    const device = phoneForTest();
    render(
      <ModalStackProvider>
        <StackedModalWithFooter {...PANEL} dataTestId="s" footer={<Button>Salvar</Button>}>
          <NineFields />
        </StackedModalWithFooter>
      </ModalStackProvider>,
    );
    const overlay = await overlayOf(device, 's');
    expect(screen.getByTestId('s-footer')).toBeTruthy();

    device.showKeyboard();

    // The bar is the paper's last part, and the paper ends where the overlay's room does.
    expect(footOf(overlay)).toBeLessThanOrEqual(KEYBOARD_TOP);
  });

  // A smoke guard: react-native-web delivers the tap whatever `keyboardShouldPersistTaps` says, so the setting
  // itself ('handled' on StackedModal's scroller) is checked in `platform/scroll-scope.scrollers.native.test.tsx`.
  it('answers the first tap on a control while a field has the keyboard up', async () => {
    const device = phoneForTest();
    const save = vi.fn();
    render(
      <ModalStackProvider>
        <StackedModal {...PANEL} dataTestId="s">
          <NineFields />
          <Button onClick={save}>Salvar</Button>
        </StackedModal>
      </ModalStackProvider>,
    );
    const body = standBody(scrollerOf(screen.getByRole('textbox', { name: fieldLabel(9) })), { top: 64, height: 720, length: 1000 });
    await focusField(9, body, 640);
    device.showKeyboard();

    pressWithMouse(screen.getByRole('button', { name: 'Salvar' }));

    expect(save).toHaveBeenCalledOnce();
  });
});
