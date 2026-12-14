import type { BannerBaseProps } from './Banner.base';

export type { BannerAction, BannerActionVariant, BannerBaseProps, BannerVariant } from './Banner.base';

export interface BannerProps extends BannerBaseProps {
  /** Custom CSS class name (web only). */
  className?: string;
}
