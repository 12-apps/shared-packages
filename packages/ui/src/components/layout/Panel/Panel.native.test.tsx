import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Panel } from './Panel.native';

describe('Panel (native)', () => {
  it('runs onSubmit from the submit, under the web ids', () => {
    const onSubmit = vi.fn();
    render(
      <Panel title="Pick one" hint="a hint" aside="a field" dataTestId="p" submit={{ label: 'Use' }} onSubmit={onSubmit}>
        the body
      </Panel>,
    );
    expect(screen.getByTestId('p-hint')).toHaveTextContent('a hint');
    expect(screen.getByTestId('p-body')).toHaveTextContent('the body');
    expect(screen.getByTestId('p-aside')).toHaveTextContent('a field');
    fireEvent.click(screen.getByTestId('p-submit'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('holds a disabled submit', () => {
    const onSubmit = vi.fn();
    render(<Panel title="Pick one" dataTestId="p" submit={{ label: 'Use', disabled: true }} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByTestId('p-submit'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('breaks a long footer label into lines instead of cutting it', () => {
    render(
      <Panel
        title="Pick one"
        dataTestId="p"
        actions={[{ label: 'Back to the list', onClick: () => undefined }]}
        submit={{ label: 'Grant the access' }}
        onSubmit={() => undefined}
      />,
    );
    for (const words of ['Back to the list', 'Grant the access']) {
      expect(screen.getByText(words)).not.toHaveStyle({ whiteSpace: 'nowrap' });
      expect(screen.getByText(words)).toHaveStyle({ flexShrink: '1' });
    }
  });

  it('draws a bare string slot inside a Text, as React Native requires', () => {
    render(
      <Panel title="Pick one" hint="a hint" aside="a field" dataTestId="p">
        the body
      </Panel>,
    );
    // react-native-web marks a Text with its text class; a bare string would sit in a View.
    for (const words of ['Pick one', 'a hint', 'a field', 'the body']) {
      expect(screen.getByText(words).className).toMatch(/css-text-/);
    }
  });

  it('is named by its title and holds a submit with no onSubmit', () => {
    const { container } = render(<Panel title="Pick one" dataTestId="p" submit={{ label: 'Use' }} />);
    const labelledBy = screen.getByTestId('p').getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(container.querySelector(`[id="${labelledBy}"]`)).toHaveTextContent('Pick one');
    expect(screen.getByTestId('p-submit')).toHaveAttribute('aria-disabled', 'true');
  });

  it('draws a fragment of text as one Text, the way React Native needs it', () => {
    const till = 3;
    render(
      <Panel title={<>Pick till {till}</>} dataTestId="p">
        <>
          the {'body'}
        </>
      </Panel>,
    );
    expect(screen.getByText('Pick till 3').className).toMatch(/css-text-/);
    expect(screen.getByText('the body').className).toMatch(/css-text-/);
  });
});
