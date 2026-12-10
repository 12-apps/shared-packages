// The editor writes no inline style of its own but an image's sizing, and makes
// no `span` (its wrappers are strong, em, u, s and a). The browser does both:
// typing over a selection that spans two blocks makes Chromium copy the moved
// text's computed style onto it (`<span style="…">`, `<em style="…">`), and a
// paste of styled html brings its styles and spans along. A colour copied from
// a computed style stays fixed when the theme changes mode (FUT-6539).
//
// The live DOM only loses the `style` attribute: removing an attribute is a
// change the browser's undo history survives, while moving a span's children
// out of it is not (an undo after a merge then duplicated text, and a paste
// could no longer be undone). The bare span left behind is unwrapped in a COPY,
// and that copy is the value the host receives and the limit counts.

// Every styled element but an image, whose `max-width`/`height` the editor's
// own image button sets (RichTextEditor.dom.ts `insertImage`). The sanitiser
// drops them the same way from a host value (RichTextEditor.sanitize.ts).
const STYLED = '[style]:not(img)';

export const dropStyles = (root: ParentNode) => {
  for (const element of Array.from(root.querySelectorAll(STYLED))) element.removeAttribute('style');
};

// Strips the inline style of every element in `editor`. Not while an IME
// composes: touching the nodes under it would end the composition; the
// composition's end or the next input does it.
export const stripStylesAfterInput = (editor: HTMLElement, event?: Event) => {
  if ((event as InputEvent | undefined)?.isComposing === true) return;
  dropStyles(editor);
};

// A copy of `editor` with no inline style (but an image's) and no bare span: a
// span still carrying a class (a custom toolbar item's) or another attribute
// is kept.
export const cleanedCopyOf = (editor: HTMLElement): HTMLElement => {
  const copy = editor.cloneNode(true) as HTMLElement;
  dropStyles(copy);
  for (const span of Array.from(copy.querySelectorAll('span'))) {
    if (span.attributes.length === 0) span.replaceWith(...Array.from(span.childNodes));
  }
  return copy;
};
