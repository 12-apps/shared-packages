import { Dimensions } from 'react-native';

export const windowHeight = (): number => Dimensions.get('window').height;
export const fontScaleNow = (): number => Dimensions.get('window').fontScale;
export const listenToNothing = () => () => undefined;

export function listenToWindow(changed: () => void): () => void {
  const subscription = Dimensions.addEventListener('change', changed);
  return () => subscription.remove();
}
