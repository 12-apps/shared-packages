/**
 * What `QrCamera` draws over a live picture, whatever the mode: white on black, the waiting frame white at 35% over
 * black, the veil black at 45% and the found wash white at 14%.
 */
export const CAMERA_CHROME = {
  ground: '#000000',
  aim: '#FFFFFF',
  aimIdle: '#595959',
  veil: 'rgba(0, 0, 0, 0.45)',
  wash: 'rgba(255, 255, 255, 0.14)',
} as const;
