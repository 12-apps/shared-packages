import type { UiLabels } from './labels';

export const PT_BR_LAZY_IMAGE_LABELS: UiLabels['lazyImage'] = {
  loadingAlt: (alt) => `${alt} (carregando)`,
  fallbackAlt: (alt) => `${alt} (imagem alternativa)`,
};
