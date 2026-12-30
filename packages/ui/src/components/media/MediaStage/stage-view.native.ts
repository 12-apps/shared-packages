import type { AccessibilityProps, ViewStyle } from 'react-native';

/** Fills the stage. */
export const FILL = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' } as const satisfies ViewStyle;

/** In sight or not: React Native has no `visibility`, so what is hidden stays laid out and draws nothing. */
export const sightStyle = (hidden: boolean): ViewStyle => ({ opacity: hidden ? 0 : 1 });

/** How a picture is announced: as an image under its words, or not at all. */
export const spokenAs = (alt: string | undefined): AccessibilityProps =>
  alt
    ? { accessible: true, accessibilityRole: 'image', accessibilityLabel: alt }
    : { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };
