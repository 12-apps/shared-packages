import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Panel } from './Panel';

describe('Panel (web)', () => {
  it('is a form when it has onSubmit, so Enter in a field runs the submit once', () => {
    const onSubmit = vi.fn();
    render(
      <Panel title="Pick one" dataTestId="p" submit={{ label: 'Use' }} onSubmit={onSubmit}>
        <input aria-label="name" />
      </Panel>,
    );
    const form = screen.getByTestId('p');
    expect(form.tagName).toBe('FORM');
    expect(form).toHaveAttribute('novalidate');
    expect(screen.getByTestId('p-submit')).toHaveAttribute('type', 'submit');
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('is a section without onSubmit, with its parts under derived ids', () => {
    const back = vi.fn();
    render(
      <Panel title="Pick one" hint="a hint" aside="a field" actions={[{ label: 'Back', onClick: back }]} dataTestId="p">
        the body
      </Panel>,
    );
    expect(screen.getByTestId('p').tagName).toBe('SECTION');
    expect(screen.getByTestId('p-hint')).toHaveTextContent('a hint');
    expect(screen.getByTestId('p-body')).toHaveTextContent('the body');
    expect(screen.getByTestId('p-aside')).toHaveTextContent('a field');
    expect(screen.getByTestId('p-footer')).toHaveTextContent('Back');
    expect(screen.getByTestId('p-action-0')).toHaveAttribute('type', 'button');
    fireEvent.click(screen.getByTestId('p-action-0'));
    expect(back).toHaveBeenCalledTimes(1);
    expect(within(screen.getByTestId('p-footer')).getAllByRole('button')).toHaveLength(1);
  });

  it('draws no footer with neither actions nor a submit: the header and the body only', () => {
    render(<Panel title="Pick one" dataTestId="p" />);
    expect(screen.getByTestId('p').children).toHaveLength(2);
    expect(screen.getByTestId('p').lastElementChild).toBe(screen.getByTestId('p-body'));
  });

  it('is named by its title', () => {
    render(<Panel title={<h2>Pick one</h2>} dataTestId="p" />);
    expect(screen.getByRole('region', { name: 'Pick one' })).toBe(screen.getByTestId('p'));
  });

  it('leaves room inside the scrolling body for the raised label of its first field', () => {
    render(<Panel title="Pick one" dataTestId="p" />);
    const body = getComputedStyle(screen.getByTestId('p-body'));
    expect(body.overflowY).toBe('auto');
    expect(body.paddingTop).toBe('8px');
    // The header gives up as much as the body takes, so the gap between them stays 16 px.
    expect(getComputedStyle(screen.getByTestId('p').firstElementChild as Element).paddingBottom).toBe('8px');
  });

  it('holds a submit that has no onSubmit to run', () => {
    render(<Panel title="Pick one" dataTestId="p" submit={{ label: 'Use' }} />);
    expect(screen.getByTestId('p-submit')).toBeDisabled();
  });
});
