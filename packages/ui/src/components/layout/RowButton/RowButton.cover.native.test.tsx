import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RowButton } from './RowButton.native';

describe('RowButton cover (native)', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['named by its label', 'Open parcel'],
    ['named by its words', undefined],
  ])('washes the card under a finger, but not with hover="ink": %s', (_, label) => {
    vi.useFakeTimers();
    const ground = (hover?: 'ink') => {
      const { unmount } = render(<RowButton cover hover={hover} aria-label={label} onClick={() => {}}>{label ? null : 'Open parcel'}</RowButton>);
      const row = screen.getByRole('button', { name: 'Open parcel' });
      // Named by its words, the finger lands on the hidden area laid over the row.
      const button = label ? row : (row.nextElementSibling as HTMLElement);
      const before = getComputedStyle(button).backgroundColor;
      fireEvent.mouseDown(button, { button: 0, buttons: 1 });
      act(() => void vi.advanceTimersByTime(500));
      const pressed = getComputedStyle(button).backgroundColor;
      unmount();
      return { before, pressed };
    };
    const washed = ground();
    expect(washed.pressed).not.toBe(washed.before);
    const ink = ground('ink');
    expect(ink.pressed).toBe(ink.before);
  });

  it('lays an empty button over the card, its words left readable beside it', () => {
    const onClick = vi.fn();
    render(
      <RowButton cover aria-label="Open parcel" onClick={onClick} testID="card" direction="row" gap={1}>
        <span>Leaves today</span>
      </RowButton>,
    );
    const button = screen.getByRole('button', { name: 'Open parcel' });
    expect(button).toHaveAttribute('data-testid', 'card');
    expect(button).toHaveStyle({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px', zIndex: '1' });
    const words = screen.getByText('Leaves today');
    expect(button).not.toContainElement(words);
    expect(words.closest('[aria-hidden]')).toBeNull();
    expect(words.parentElement).toHaveStyle({ flexDirection: 'row', gap: '8px' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is named by its words when it has no label, with one button for a reader and the whole card for a finger', () => {
    const onClick = vi.fn();
    const Name = () => <span>Parcel 12</span>;
    const { container } = render(<RowButton cover onClick={onClick} testID="card"><Name /></RowButton>);
    const button = screen.getByRole('button', { name: 'Parcel 12' });
    expect(button).toHaveAttribute('data-testid', 'card');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    const area = container.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(area).toHaveStyle({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px', zIndex: '1' });
    expect(area).toBeEmptyDOMElement();
    expect(area).toHaveAttribute('tabindex', '-1');
    fireEvent.click(area);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('does nothing while disabled and unlabelled, by the words or by the card', () => {
    const onClick = vi.fn();
    const { container } = render(<RowButton cover disabled onClick={onClick}><span>Parcel 12</span></RowButton>);
    fireEvent.click(screen.getByRole('button', { name: 'Parcel 12' }));
    fireEvent.click(container.querySelector('[aria-hidden="true"]') as HTMLElement);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('does nothing while disabled', () => {
    const onClick = vi.fn();
    render(<RowButton cover disabled aria-label="x" onClick={onClick} testID="off" />);
    fireEvent.click(screen.getByTestId('off'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps one pressable around its words without cover', () => {
    render(<RowButton aria-label="x" onClick={() => {}}><span>Words</span></RowButton>);
    expect(screen.getByRole('button')).toContainElement(screen.getByText('Words'));
  });
});
