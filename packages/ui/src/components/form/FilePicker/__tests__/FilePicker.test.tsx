import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FilePicker, useFilePicker } from '../FilePicker';

afterEach(cleanup);

const video = (name = 'a.mp4'): File => new File(['x'], name, { type: 'video/mp4' });

function pick(input: HTMLElement, files: File[]): void {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  fireEvent.change(input);
}

describe('FilePicker', () => {
  it('hands the picked files over in order, and passes the input attributes through', () => {
    const onFiles = vi.fn();
    render(<FilePicker onFiles={onFiles} accept="video/*" multiple data-testid="picker" id="p" />);
    const input = screen.getByTestId('picker') as HTMLInputElement;
    expect(input.type).toBe('file');
    expect(input.accept).toBe('video/*');
    expect(input.multiple).toBe(true);
    expect(input.id).toBe('p');
    const a = video('a.mp4');
    const b = video('b.mp4');
    pick(input, [a, b]);
    expect(onFiles).toHaveBeenCalledWith([a, b]);
  });

  it('clears the value after a pick so the same file fires again', () => {
    const onFiles = vi.fn();
    render(<FilePicker onFiles={onFiles} data-testid="picker" />);
    const input = screen.getByTestId('picker') as HTMLInputElement;
    const file = video();
    pick(input, [file]);
    pick(input, [file]);
    expect(onFiles).toHaveBeenCalledTimes(2);
    expect(input.value).toBe('');
  });

  it('is hidden from the tab order and the screen reader', () => {
    render(<FilePicker onFiles={vi.fn()} data-testid="picker" />);
    const input = screen.getByTestId('picker');
    expect(input.getAttribute('aria-hidden')).toBe('true');
    expect(input.style.display).toBe('none');
  });

  it('opens the dialog from a press through useFilePicker', () => {
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    function Demo(): React.ReactElement {
      const { inputRef, open } = useFilePicker();
      return (
        <>
          <FilePicker ref={inputRef} onFiles={vi.fn()} />
          <button type="button" onClick={open}>
            open
          </button>
        </>
      );
    }
    render(<Demo />);
    fireEvent.click(screen.getByText('open'));
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('a disabled picker is a disabled input', () => {
    render(<FilePicker onFiles={vi.fn()} disabled data-testid="picker" />);
    expect((screen.getByTestId('picker') as HTMLInputElement).disabled).toBe(true);
  });
});
