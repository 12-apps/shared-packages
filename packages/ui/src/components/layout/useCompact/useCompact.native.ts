import { useWindowDimensions } from 'react-native';

/** `true` while the window is narrower than `px`, following rotation and resizing. */
export function useCompact(px: number): boolean {
  return useWindowDimensions().width < px;
}
