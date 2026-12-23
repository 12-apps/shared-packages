import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { createUiTheme } from '../../../tokens/theme';
import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';
import { FormContainer, SubmitButton } from '../total-form';
import { Button } from './Button';
import { buttonProgressColors } from './Button.progress.colors';

/** FUT-4574's option C: the button is the bar of what it waits for. */
describe('Button with progress', () => {
  const progress = { fraction: 0.62, label: 'Sending photo · ~5 s' };

  it('is aria-disabled and aria-busy, focusable, and shows the label in place of its children', () => {
    render(
      <Button dataTestId="b" progress={progress}>
        Publish
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Sending photo · ~5 s' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toBeEnabled();
    expect(button).not.toHaveTextContent('Publish');
    expect(screen.getByTestId('b-progress-fill')).toHaveAttribute('data-value', '62');
  });

  it('a press calls nothing, and submits nothing', () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" onClick={onClick} progress={progress}>
          Publish
        </Button>
      </form>,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('is never disabled, whatever disabled or loading say', () => {
    render(
      <Button disabled loading progress={progress}>
        Publish
      </Button>,
    );
    expect(screen.getByRole('button')).toBeEnabled();
  });

  it('paints the track, not the gradient its label cannot read on (FUT-8028)', () => {
    render(
      <Button dataTestId="b" variant="gradient" progress={progress}>
        Publish
      </Button>,
    );
    const button = screen.getByTestId('b');
    expect(getComputedStyle(button).backgroundImage).toBe('none');
    expect(emittedCss(button)).toMatch(/:hover[^{]*\{[^}]*background-image:\s*none/);
    // The gradient's hover brightness would lift the track under its label.
    expect(emittedCss(button)).toMatch(/:hover[^{]*\{[^}]*filter:\s*none/);
    // The image goes at once, so nothing the label reads on may fade in after it.
    expect(getComputedStyle(button).transition).not.toMatch(/all|color|background|filter/);
  });

  it('paints a track and a fill that hold the contrast the theme declares (FUT-8028)', () => {
    // A pair the host states is kept, so this fill does not reach 7 before the bar moves it.
    const info = { main: '#0288d1', contrastText: '#fff' };
    const strict = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { info }, contrast: { text: 7 } })));
    const { main, contrastText } = strict.palette.info;
    const bar = buttonProgressColors(main, contrastText, 7);
    expect(bar.track).not.toBe(buttonProgressColors(main, contrastText).track);
    render(
      <ThemeProvider theme={strict}>
        <Button dataTestId="b" color="info" progress={progress}>
          Publish
        </Button>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('b')).toHaveStyle({ backgroundColor: bar.track });
    expect(screen.getByTestId('b-progress-fill')).toHaveStyle({ backgroundColor: bar.fill });
  });

  it('draws a spinner and no fill when the fraction is unknown', () => {
    render(
      <Button dataTestId="b" progress={{ fraction: null, label: 'Saving photo…' }}>
        Publish
      </Button>,
    );
    expect(screen.getByTestId('b-progress-spinner')).toBeInTheDocument();
    expect(screen.queryAllByTestId('b-progress-fill')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Saving photo…' })).toHaveAttribute('aria-busy', 'true');
  });

  it('acts again once progress is gone', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button onClick={onClick} progress={progress}>
        Publish
      </Button>,
    );
    rerender(<Button onClick={onClick}>Publish</Button>);
    const button = screen.getByRole('button', { name: 'Publish' });
    expect(button).not.toHaveAttribute('aria-disabled');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('SubmitButton forwards progress', () => {
  it('renders the bar and submits nothing on a press', () => {
    const onSubmit = vi.fn();
    render(
      <FormContainer initialValues={{}} onSubmit={onSubmit}>
        <SubmitButton progress={{ fraction: 0.3, label: 'Sending photo · ~5 s' }}>Save</SubmitButton>
      </FormContainer>,
    );
    const button = screen.getByTestId('total-form-submit');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveTextContent('Sending photo · ~5 s');
    fireEvent.click(button);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
