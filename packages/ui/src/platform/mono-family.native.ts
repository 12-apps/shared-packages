import { Platform } from 'react-native';

import type { UiTheme } from '../tokens/theme';

/** The host's monospace, or the platform's own. */
export const monoFamily = (theme: UiTheme): string | undefined =>
  theme.typography.monospaceFontFamily ?? Platform.select({ ios: 'Menlo', default: 'monospace' });
