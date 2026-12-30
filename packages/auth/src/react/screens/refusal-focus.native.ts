const ignore = (): void => undefined;

/** A device always has a screen to float the refusal on, and no `document`. */
export function canFloat(): boolean {
  return true;
}

/** The device scrolls the field being typed in clear by itself: nothing to keep here. */
export function useRefusalFocus(_onClose: () => void): (node: unknown) => void {
  return ignore;
}
