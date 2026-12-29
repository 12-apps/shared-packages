import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CompactAlert } from './CompactAlert.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Alert } from '../Alert/Alert.native';

describe('CompactAlert (native)', () => {
  it('gives the close button the field height both ways', () => {
    render(<CompactAlert closable closeLabel="Close" description="x" />);
    expect(screen.getByTestId('alert-close')).toHaveStyle({ minWidth: '40px', minHeight: '40px' });
  });

  it('follows the field height a host gives its theme', () => {
    render(<UiProvider theme={{ fieldHeight: 3.5 }}><CompactAlert closable closeLabel="Close" description="x" /></UiProvider>);
    expect(screen.getByTestId('alert-close')).toHaveStyle({ minWidth: '56px', minHeight: '56px' });
  });

  it('has less room around its words than an Alert, whose close button stays as it is', () => {
    render(<><CompactAlert closable closeLabel="Close" description="x" dataTestId="tight" /><Alert closable closeLabel="Close" description="x" dataTestId="usual" /></>);
    const theme = createUiTheme();
    const room = { paddingTop: `${theme.spacing(1)}px`, paddingLeft: `${theme.spacing(1.5)}px` };
    expect(screen.getByTestId('tight')).toHaveStyle(room);
    expect(screen.getByTestId('usual')).not.toHaveStyle(room);
    expect(screen.getByTestId('usual-close')).not.toHaveStyle({ minHeight: '40px' });
  });

  it('closes as an Alert does', async () => {
    const onClose = vi.fn();
    render(<CompactAlert closable closeLabel="Close" onClose={onClose} description="x" />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
