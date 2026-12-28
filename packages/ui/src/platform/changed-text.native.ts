import * as React from 'react';

/** `text` once it has changed, nothing before: a live region is silent about what it opened with. */
export function useChangedText(text: string): string {
  const [seen, setSeen] = React.useState({ text, changed: false });
  if (seen.text !== text) setSeen({ text, changed: true });
  return seen.changed ? seen.text : '';
}
