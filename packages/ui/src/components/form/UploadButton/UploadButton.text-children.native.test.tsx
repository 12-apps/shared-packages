import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { UploadButton } from './index.native';
import { PT_BR_UPLOAD_BUTTON_COPY as COPY } from '../../../pt-BR';
import { drawnColour, runLook, textOutsideText, textRun } from '../../../test-utils/bare-text';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();
const pickFiles = vi.fn(async () => []);

/** FUT-8538: an icon that is text reads inside a `Text`: the button's in its label's ink, the dropzone's in the text ink. */
describe('UploadButton (native) text icon', () => {
  it('default: draws a string icon inside a Text, in the label’s colour', () => {
    const { container } = render(<UploadButton copy={COPY} label="Enviar foto" icon="★" onSelect={vi.fn()} pickFiles={pickFiles} />);
    expect(textOutsideText(container)).toEqual([]);
    expect(runLook(textRun(container, '★'))?.color).toBe(runLook(textRun(container, 'Enviar foto'))?.color);
    expect(textRun(container, '★')).not.toBeNull();
  });

  it('dropzone: draws a string and a number icon inside a Text, in the text ink', () => {
    const { container } = render(
      <>
        <UploadButton variant="dropzone" copy={COPY} label="Foto" icon="★" onSelect={vi.fn()} pickFiles={pickFiles} />
        <UploadButton variant="dropzone" copy={COPY} label="Nota" icon={7} onSelect={vi.fn()} pickFiles={pickFiles} />
      </>,
    );
    expect(textOutsideText(container)).toEqual([]);
    const ink = drawnColour(theme.palette.text.primary);
    expect(textRun(container, '★')).toHaveStyle({ color: ink });
    expect(textRun(container, '7')).toHaveStyle({ color: ink });
  });
});
