import * as React from 'react';
import { Platform, type Text, type View } from 'react-native';

import { focusOn } from '../../../platform/focus.native';
import { focusedField } from '../../../platform/focused-field.native';
import { focusBox, holdsFocus, type PageElement } from '../../../platform/page-focus.native';

/** What Tab can stop on, as the web's `Dialog.focus` lists it. */
const FOCUSABLE = [
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'a[href]',
  'button',
  '[tabindex]',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
].join(',');

/**
 * In a browser: the first control in `body` that takes the focus, else `body`.
 * A control that is not drawn refuses it, so the next one is asked. A field
 * that focused itself keeps it.
 */
function focusInto(body: PageElement): void {
  if (holdsFocus(body)) return;
  for (const control of body.querySelectorAll(FOCUSABLE)) {
    if (control.tabIndex < 0 || control.matches(':disabled')) continue;
    control.focus();
    if (body.ownerDocument.activeElement === control) return;
  }
  focusBox(body);
}

/**
 * Focus follows the card: into it as it opens, back to Edit as it closes, and
 * only then: a card mounted open leaves the focus where the page put it.
 *
 * A device has no first control to ask for, so there the screen reader is taken
 * to the title, which is read before the form, unless a field of the form took
 * the keyboard as it opened. A field focused before that is not in the card.
 */
export function useFocusHandoff(open: boolean) {
  const bodyRef = React.useRef<View>(null);
  const titleRef = React.useRef<Text>(null);
  const editRef = React.useRef<View>(null);
  const previous = React.useRef(open);
  const fieldBefore = React.useRef<ReturnType<typeof focusedField>>(null);
  // Runs before any layout effect, which is where a form focuses its own field.
  React.useInsertionEffect(() => {
    fieldBefore.current = focusedField();
  }, [open]);
  React.useLayoutEffect(() => {
    if (previous.current === open) return;
    previous.current = open;
    if (!open) focusOn(editRef.current);
    else if (Platform.OS !== 'web') {
      const field = focusedField();
      if (!field || field === fieldBefore.current) focusOn(titleRef.current);
    } else if (bodyRef.current) focusInto(bodyRef.current as unknown as PageElement);
  }, [open]);
  return { bodyRef, titleRef, editRef };
}
