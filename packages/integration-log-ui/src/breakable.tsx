import { Fragment, type JSX } from 'react';

/**
 * An id as one readable run that may break after each `.` (`charge.` /
 * `create`), so a narrow column wraps an operation name between its parts
 * rather than mid-word. A part still too long for the line breaks where the
 * container's `overflowWrap` lets it.
 */
export function Breakable({ text }: { text: string }): JSX.Element {
  const parts = text.split(/(?<=\.)/);
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}
