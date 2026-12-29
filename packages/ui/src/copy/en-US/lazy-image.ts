import type { UiLabels } from '../labels';

export const EN_US_LAZY_IMAGE_LABELS: UiLabels['lazyImage'] = {
  loadingAlt: (alt) => `${alt} (loading)`,
  fallbackAlt: (alt) => `${alt} (fallback)`,
};
