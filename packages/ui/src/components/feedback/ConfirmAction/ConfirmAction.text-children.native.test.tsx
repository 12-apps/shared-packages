import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { ConfirmAction } from './ConfirmAction.native';
import type { ConfirmActionCopy } from '../../../copy';
import { runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';

const COPY: ConfirmActionCopy = {
  cancel: 'Cancelar',
  defaultError: 'Não deu certo.',
  irreversible: 'Não dá para desfazer.',
  typeToConfirm: (word: string) => `Digite ${word} para confirmar`,
};

/** The dialog open on `description`; the body's look and any text left outside a `Text`. */
async function openOn(description: React.ReactNode, words: string) {
  render(
    <ConfirmAction title="Excluir?" confirmText="Excluir" errorText="Não foi possível excluir." copy={COPY} description={description} dataTestId="c" onConfirm={() => {}}>
      {(request) => (
        <button type="button" onClick={request}>
          trigger
        </button>
      )}
    </ConfirmAction>,
  );
  await act(async () => void fireEvent.click(screen.getByText('trigger')));
  const body = screen.getByTestId('c-description');
  const found = { look: runLook(textRun(body, words)), bare: textOutsideText(body) };
  cleanup();
  return found;
}

/** FUT-8538: a description that is not a lone string reads inside a `Text`, set as a string one is. */
describe('ConfirmAction (native) text description', () => {
  it('draws a fragment and a number description inside a Text, in the string description’s style', async () => {
    const plain = await openOn('Some de vez', 'Some de vez');
    expect(plain.look).not.toBeNull();
    expect(await openOn(<>{3} itens</>, '3 itens')).toEqual({ look: plain.look, bare: [] });
    expect(await openOn(42, '42')).toEqual({ look: plain.look, bare: [] });
  });
});
