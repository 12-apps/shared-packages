const ignore = (): void => undefined;

/** A device's page is scrolled by the host's own screen; the notice says itself to a screen reader as an alert. */
export function useReveal(): { before: (node: unknown) => void; after: (node: unknown) => void } {
  return { before: ignore, after: ignore };
}
