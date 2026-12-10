import { isBlankContent, stripCaretPlaceholders } from './RichTextEditor.placeholders';
import { sanitize } from './RichTextEditor.sanitize';
import { cleanedCopyOf } from './RichTextEditor.unwrap';

// The value the host receives for a cleaned copy of the editor: `''` for a
// blank body, else the copy through the same sanitiser the screen uses, so a
// tag or attribute the allow-list refuses never reaches the host (FUT-6585).
export const valueOf = (cleaned: HTMLElement): string =>
  isBlankContent(cleaned) ? '' : stripCaretPlaceholders(sanitize(cleaned.innerHTML));

// The value the editor's last accepted html stands for. It is sanitised before
// it is parsed, into a document of its own, so nothing in it fetches or runs.
export const valueOfContent = (content: string): string => {
  const { body } = document.implementation.createHTMLDocument('');
  body.innerHTML = sanitize(content);
  return valueOf(cleanedCopyOf(body));
};
