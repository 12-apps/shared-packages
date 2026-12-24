import type { MenubarProps } from '../Menubar.types';

/** On the web what stands on the bar inherits the bar's own text colour, so it names none. */
export const useInkOf = (_bar: MenubarProps): string | undefined => undefined;
