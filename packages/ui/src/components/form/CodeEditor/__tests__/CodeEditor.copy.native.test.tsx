import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { PT_BR_CODE_EDITOR_COPY as copy } from '../../../../pt-BR.form';
import { CodeEditor } from '../CodeEditor.native';

afterEach(() => void Reflect.deleteProperty(navigator, 'clipboard'));

it("does not say copied when the browser refuses the editor's text", async () => {
  const writeText = () => Promise.reject(new DOMException('refused', 'NotAllowedError'));
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(<CodeEditor copy={copy} language="sql" value="select 1" />);
  const button = screen.getByTestId('code-editor-copy-btn');
  await act(async () => void fireEvent.click(button));
  expect(button).toHaveAttribute('aria-label', copy.copyToClipboard);
});
