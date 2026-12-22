export interface FilePickerProps {
  /** Called with the files the person picked, in the order the browser gave them. Never empty-handed twice: an empty pick (dialog closed) calls it with `[]`. */
  onFiles: (files: globalThis.File[]) => void;

  /** The `accept` of the input: MIME types and extensions, comma separated. */
  accept?: string;

  /** Mobile camera hint. */
  capture?: 'user' | 'environment';

  /** More than one file in one pick. Default false. */
  multiple?: boolean;

  disabled?: boolean;

  /** The input's id. */
  id?: string;

  'data-testid'?: string;
}
