import type { RichEditorToolbarCopy } from '../../../copy';
import type { TextareaSharedProps } from './Textarea.base';
import type { TextareaAutosizeProps } from '@mui/material/TextareaAutosize/index.js';
import type React from 'react';

/**
 * The rich variant mounts a formatting toolbar of ten glyph buttons; the other
 * three variants mount no toolbar at all. So only that variant owes the words
 * — a plain textarea is not asked for tooltips it has nowhere to put.
 */
type TextareaRichCopy =
  | { variant?: 'default' | 'autosize' | 'resizable'; richEditorCopy?: never }
  | { variant: 'rich'; richEditorCopy: RichEditorToolbarCopy };

export type TextareaProps = TextareaBaseProps & TextareaRichCopy;

export interface TextareaBaseProps
  extends Omit<TextareaAutosizeProps, 'variant' | keyof TextareaSharedProps>, TextareaSharedProps {
  /**
   * The variant of the textarea
   */
  variant?: 'default' | 'autosize' | 'resizable' | 'rich';
  
  /**
   * Whether the label should have a glass effect
   */
  glassLabel?: boolean;
  
  /**
   * Whether the textarea should have a glow effect
   */
  glow?: boolean;
  
  /**
   * Custom icon to display
   */
  icon?: React.ReactNode;
  
  /**
   * Position of the icon
   */
  iconPosition?: 'start' | 'end';
  
  /**
   * Whether the textarea should have glass morphism effect
   */
  glass?: boolean;
  
  /**
   * Whether the textarea should have gradient borders
   */
  gradient?: boolean;
}
