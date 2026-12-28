/**
 * The upload trigger stands on the 40px tap floor and writes its label as given,
 * as the library's own `Button` does (FUT-7781): it is MUI's raw button, which
 * drew 36.5px and capitals.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { UPLOAD_BUTTON_COPY } from '../../../locales';
import { Button } from '../Button';
import { UploadButton } from '../UploadButton';

afterEach(cleanup);

describe.each(['default', 'outline', 'ghost'] as const)('UploadButton %s', (variant) => {
  it.each([false, true])('is floored at 40px with the label as written (disabled: %s)', (disabled) => {
    render(
      <ThemeProvider theme={createTheme()}>
        <UploadButton
          copy={UPLOAD_BUTTON_COPY['pt-BR']}
          variant={variant}
          label="Trocar imagem"
          disabled={disabled}
          onSelect={() => undefined}
          data-testid="upload"
        />
        <Button dataTestId="button">Trocar imagem</Button>
      </ThemeProvider>,
    );
    const style = getComputedStyle(screen.getByTestId('upload'));
    expect(style.minHeight).toBe('max(2.5rem, 2.5rem)');
    expect(style.textTransform).toBe('none');
    expect(style.textTransform).toBe(getComputedStyle(screen.getByTestId('button')).textTransform);
  });
});
