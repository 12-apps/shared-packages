/** `<root>-<part>` when the host gave a root test id, else nothing. */
export const partTestId = (root: string | undefined, part: string): string | undefined =>
  root ? `${root}-${part}` : undefined;
