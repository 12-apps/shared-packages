/** The props both renderers' `platform` pieces take. No MUI and no react-native here. */
import type { ReactNode } from 'react';

export interface LineProps {
  /** What the text is: the web draws the element, a device reads out a heading as one. */
  as: 'p' | 'span' | 'h3';
  variant: 'body' | 'caption';
  size?: 'sm';
  weight?: 'semibold' | 'bold';
  color?: 'secondary' | 'danger';
  fade?: false;
  wrapAnywhere?: boolean;
  dataTestId?: string;
  children: ReactNode;
}

export interface NoteBlockProps {
  label: string;
  testId: string;
  children: ReactNode;
}

export interface OpenAddressProps {
  address: string;
  label: string;
  testId: string;
  /** The address did not open. A browser reports none: it opens the tab itself. */
  onFailed: (error: unknown) => void;
}

export interface ReasonFieldProps {
  label: string;
  /** Empty while nothing is chosen. */
  value: string;
  onChange: (code: string) => void;
  options: { value: string; label: string }[];
  testId: string;
}

export interface CopyAddressProps {
  /** Empty when there is nothing to say before the button. */
  meta: string;
  label: string;
  address: () => string;
  onCopied: () => void;
  testId: string;
}
