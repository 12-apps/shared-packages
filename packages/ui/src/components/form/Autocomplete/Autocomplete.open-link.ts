/** Default link opener: a new tab with `noopener,noreferrer`. SSR-guarded. */
export const defaultOpenLink = (url: string): void => {
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};
