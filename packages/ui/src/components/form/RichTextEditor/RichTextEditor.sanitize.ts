import DOMPurify from 'dompurify';

import { dropStyles } from './RichTextEditor.unwrap';

// Deliberately narrow: anything not listed is stripped, and no data-* attributes
// survive, so pasted markup cannot smuggle in behaviour.
const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    'p', 'br', 'strong', 'em', 'u', 's', 'a', 'img', 'ul', 'ol', 'li',
    'blockquote', 'pre', 'code', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div',
  ],
  ALLOWED_ATTR: ['href', 'src', 'alt', 'target', 'rel', 'style', 'class'],
  ALLOW_DATA_ATTR: false,
  KEEP_CONTENT: true,
};

// The one way editor html reaches the DOM. Both writes (the render-path effect
// and the over-limit restore) use it, so they cannot drift to different configs.
// It drops every inline style but an image's, as an input does
// (RichTextEditor.unwrap.ts): a host value's style kept on the first render
// was removed by the first keystroke, so typing one letter changed the value
// (FUT-6581). The string mode is kept on purpose: with RETURN_DOM, DOMPurify
// removes an element carrying a disallowed `is` attribute, text included,
// where the string mode only empties the attribute. The clean string is then
// parsed into a document of its own, never the live one, so nothing fetches
// or runs while the styles are dropped.
export const sanitize = (html: string): string => {
  const clean = DOMPurify.sanitize(html, SANITIZE_CONFIG);
  const { body } = document.implementation.createHTMLDocument('');
  body.innerHTML = clean;
  dropStyles(body);
  return body.innerHTML;
};
