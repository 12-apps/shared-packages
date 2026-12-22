import { LIGHTBOX_DEFAULTS } from './Lightbox.metrics';
import type { LightboxProps } from './Lightbox.types';

export type ResolvedLightboxProps = LightboxProps &
  Required<Pick<LightboxProps, keyof typeof LIGHTBOX_DEFAULTS>>;

// Strips explicitly-undefined props before the merge, so `prop={undefined}` still
// falls back to the default exactly as a destructuring default would.
const definedProps = (props: LightboxProps): Partial<LightboxProps> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<LightboxProps>;

// Applied as a merge rather than destructuring defaults, which would otherwise
// put nine branches into the component's own complexity budget.
export const resolveLightboxProps = (props: LightboxProps): ResolvedLightboxProps =>
  ({ ...LIGHTBOX_DEFAULTS, ...definedProps(props) }) as ResolvedLightboxProps;
