import { type GroupColours, toggleGroupColours } from './toggle-group-paint';

/**
 * The colours of outlined options with a tinted choice, on either renderer: each on the paper, the chosen one on a tenth
 * of the colour's `main` with its dark step as the ink, every ink held at the theme's number on what lies under it.
 */
export const tintOf = (theme: Parameters<typeof toggleGroupColours>[0], { main, dark }: { main: string; dark: string }): GroupColours =>
  toggleGroupColours(theme, { look: 'grouped', selection: 'outlined', color: main, role: { main, dark, light: main, contrastText: dark } });
