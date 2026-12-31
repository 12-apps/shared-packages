import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import {
  bounceAnimation,
  glowAnimation,
  pulseAnimation,
  rippleAnimation,
  shimmerAnimation,
  spinAnimation,
} from './Switch.animations';
import {
  DISABLED,
  IOS_BASE_OFFSET,
  IOS_TRAVEL_INSET,
  SWITCH_GLASS,
  SWITCH_GLOW,
  SWITCH_FOCUS_RING,
  SWITCH_GRADIENT,
  SWITCH_HOVER,
  SWITCH_PULSE,
  SWITCH_RIPPLE,
  SWITCH_SPINNER,
  SWITCH_TRANSITION,
  THUMB_ELEVATION,
  THUMB_RADIUS,
  TRACK_LABEL,
  TRACK_RADIUS,
  geometryOf,
  iosThumbShadow,
  iosTrackShadow,
  lookOf,
  seconds,
  showsTrackLabels,
  type SwitchGeometry,
  type SwitchLook,
} from './Switch.metrics';
import { TAP_THROUGH } from './Switch.tap-through';
import type { SwitchVariant } from './Switch.base';

import { controlRole } from '../../../tokens/control-role';
import { rem } from '../../../tokens/relative';
import { type SwitchColours, switchColours, type SwitchState } from '../../../tokens/switch-paint';
import type { ColorValue, SizeValue } from '../../../tokens/vocabulary';

// Every number below comes from `./Switch.metrics` and every colour from `tokens/switch-paint`, which the native
// renderer reads too. The elevations stay on the MUI theme so a host that re-themes them keeps moving the web.

export interface SwitchFlags {
  customVariant?: SwitchVariant;
  customColor?: ColorValue;
  customSize?: SizeValue;
  glow?: boolean;
  glass?: boolean;
  gradient?: boolean;
  trackWidth?: number;
  trackHeight?: number;
  onText?: string;
  offText?: string;
  loading?: boolean;
  ripple?: boolean;
  pulse?: boolean;
  /** Set once the touch area is behind the control. */
  tapSize?: number;
}

const hasWords = ({ customVariant, onText, offText }: SwitchFlags): boolean => showsTrackLabels(customVariant, onText, offText);

const coloursOf = (theme: Theme, { customColor, customVariant, glass, gradient }: SwitchFlags): SwitchColours =>
  switchColours(theme, { ...controlRole(theme, customColor), look: lookOf(customVariant), glass, gradient });

/** A metrics radius on the web: its px through the type scale, a percentage as-is. */
const lengthOrPercent = (theme: Theme, value: number | string): string =>
  typeof value === 'number' ? rem(theme, value) : value;

const thumbShadow = (theme: Theme, { iosThumb }: SwitchColours, look: SwitchLook): string =>
  look === 'ios'
    ? iosThumbShadow(iosThumb, (px) => rem(theme, px))
    : (theme.shadows[THUMB_ELEVATION[look]] ?? 'none');

/** The ripple that expands from the thumb on hover. */
const rippleOverlay = ({ ripple }: SwitchColours): CSSObject => ({
  content: '""',
  position: 'absolute',
  top: '50%',
  left: '50%',
  width: '100%',
  height: '100%',
  borderRadius: '50%',
  background: ripple,
  animation: `${rippleAnimation} ${seconds(SWITCH_RIPPLE.ms)} ease-out`,
  transform: 'translate(-50%, -50%)',
  pointerEvents: 'none',
});

/** A track's paint: its gradient where it has one, with nothing under it to show through, else its flat colour. */
const trackPaint = ({ track, image }: Pick<SwitchState, 'track' | 'image'>): CSSObject => (image ? { backgroundColor: 'transparent', backgroundImage: image } : { backgroundColor: track });

/** The colour of both words of the `label` variant, which lie on the one track. */
const wordsIn = (ink: string): CSSObject => ({ '&::before, &::after': { color: ink } });

/** The checked track: the filled bar behind the thumb once the switch is on. */
const checkedTrack = (theme: Theme, flags: SwitchFlags, { checked, halo }: SwitchColours): CSSObject => ({
  opacity: 1,
  border: 0,
  position: 'relative',
  overflow: 'hidden',
  ...(flags.glow && {
    animation: `${glowAnimation(theme)} ${seconds(SWITCH_GLOW.ms)} ease-in-out infinite`,
    boxShadow: `0 0 ${rem(theme, SWITCH_GLOW.blur)} ${halo.glow}, inset 0 0 ${rem(theme, SWITCH_GLOW.insetBlur)} ${halo.inset}`,
  }),
  ...trackPaint(checked),
  ...(checked.image && {
    backgroundSize: '200% 100%',
    animation: `${shimmerAnimation} ${seconds(SWITCH_GRADIENT.shimmerMs)} ease infinite`,
  }),
  ...(hasWords(flags) && { ...wordsIn(checked.ink), '&::before': { opacity: 1 }, '&::after': { opacity: 0 } }),
});

/** A disabled track fades. One that carries words is painted in the faded colour instead: an opacity would take the words with it. */
const disabledTrack = (flags: SwitchFlags, { off }: SwitchState, opacity: number): CSSObject =>
  hasWords(flags) ? { ...trackPaint(off), opacity: 1, animation: 'none', boxShadow: 'none', ...wordsIn(off.ink) } : { opacity };

const switchBaseSx = (
  theme: Theme,
  flags: SwitchFlags,
  colours: SwitchColours,
  geometry: SwitchGeometry,
  look: SwitchLook,
): CSSObject => {
  const { width, thumbSize, padding } = geometry;
  const isIos = look === 'ios';
  const { rest, checked, halo } = colours;

  return {
    padding: rem(theme, padding),
    margin: 0,
    transitionDuration: `${SWITCH_TRANSITION.ms}ms`,
    transitionTimingFunction: SWITCH_TRANSITION.easing,
    ...(isIos && { transform: `translateX(${rem(theme, IOS_BASE_OFFSET)})` }),
    '&:hover': {
      '& .MuiSwitch-thumb': {
        transform: flags.loading ? 'none' : `scale(${SWITCH_HOVER.thumbScale})`,
        boxShadow: `${theme.shadows[SWITCH_HOVER.elevation]}, 0 0 ${rem(theme, SWITCH_HOVER.blur)} ${halo.hover}`,
      },
      ...(flags.ripple && { '&::after': rippleOverlay(colours) }),
    },
    '&.Mui-checked': {
      // The thumb travels the track minus its own width and both paddings; the
      // iOS look insets differently, so it gets its own distance.
      transform: `translateX(${rem(theme, width - thumbSize - padding * 2)})`,
      color: checked.ink,
      '& .MuiSwitch-thumb': {
        animation: flags.loading ? 'none' : `${bounceAnimation} ${seconds(SWITCH_TRANSITION.ms)} ease-out`,
        /*
          GLASS KEEPS ITS WASH AND GAINS AN OUTLINE (FUT-2067).

          It used to keep the wash and nothing else, on the argument that a
          translucent thumb MEANS to show the track through itself, so painting
          it opaque would be repainting the variant rather than fixing it. The
          first half of that is still true and this still does not touch the
          fill. The second half was doing more work than the number supports:
          the glass thumb keeps **0.9** of its paper, so nine parts in ten of the knob
          are `background.paper` and one part is the track. On a pale brand that
          composites to within about 1.1:1 of the bar it is sitting on — the
          same "reads as OFF while it is on" state FUT-1924 exists for, in the
          one variant whose own argument points AT the tenant-controlled
          surface.

          So the separation moves to the EDGE, which is the thing a glass
          surface is allowed to have. The colour is the checked track's ink — the
          same derivation the opaque thumb gets, so there is one rule for "what
          reads on this track" rather than two — at full strength rather than
          the faint `divider` hairline the resting thumb wears,
          which on a pale track is not an outline at all.

          Checked only. The resting track is `action.disabled` washed over the
          page, which no tenant chooses, so the quiet hairline stays right
          there.
        */
        ...(flags.glass
          ? { borderColor: checked.ink }
          : { backgroundColor: checked.thumb }),
        ...(flags.loading && { '&::after': spinnerLine(theme, checked.spinner) }),
      },
      '& + .MuiSwitch-track': checkedTrack(theme, flags, colours),
      '&.Mui-disabled + .MuiSwitch-track': disabledTrack(flags, checked, DISABLED.checkedTrackOpacity),
      ...(isIos && { transform: `translateX(${rem(theme, width - thumbSize - IOS_TRAVEL_INSET)})` }),
    },
    '&.Mui-focusVisible .MuiSwitch-thumb': { border: `${rem(theme, SWITCH_FOCUS_RING.width)} solid ${rest.ring}` },
    '&.Mui-checked.Mui-focusVisible .MuiSwitch-thumb': { borderColor: checked.ring },
    '&.Mui-disabled + .MuiSwitch-track': disabledTrack(flags, rest, DISABLED.trackOpacity),
  };
};

/** The turning ring's three painted quarters. */
const spinnerLine = (theme: Theme, ink: string): CSSObject => {
  const line = `${rem(theme, SWITCH_SPINNER.borderWidth)} solid`;
  return { border: `${line} ${ink}`, borderTop: `${line} transparent` };
};

const thumbSx = (
  theme: Theme,
  flags: SwitchFlags,
  colours: SwitchColours,
  thumbSize: number,
  look: SwitchLook,
): CSSObject => ({
  width: rem(theme, thumbSize),
  height: rem(theme, thumbSize),
  borderRadius: lengthOrPercent(theme, THUMB_RADIUS[look](thumbSize)),
  // `.Mui-checked` above replaces this for the brand-filled track.
  backgroundColor: colours.rest.thumb,
  boxShadow: thumbShadow(theme, colours, look),
  transition: `all ${seconds(SWITCH_TRANSITION.ms)} ${SWITCH_TRANSITION.easing}`,
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  ...(flags.glass && {
    backdropFilter: `blur(${rem(theme, SWITCH_GLASS.thumbBlur)})`,
    border: `1px solid ${colours.pane}`,
  }),
  ...(flags.pulse && { animation: `${pulseAnimation} ${seconds(SWITCH_PULSE.ms)} ease-in-out infinite` }),
  ...(flags.loading && {
    // A spinner drawn inside the thumb rather than over the whole control.
    '&::after': {
      content: '""',
      position: 'absolute',
      width: rem(theme, thumbSize * SWITCH_SPINNER.sizeRatio),
      height: rem(theme, thumbSize * SWITCH_SPINNER.sizeRatio),
      ...spinnerLine(theme, colours.rest.spinner),
      borderRadius: '50%',
      animation: `${spinAnimation} ${seconds(SWITCH_SPINNER.ms)} linear infinite`,
    },
  }),
});

/** The on/off wording the `label` variant prints inside the track. */
const trackLabels = (theme: Theme, ink: string, { onText, offText }: SwitchFlags): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingLeft: theme.spacing(TRACK_LABEL.insetUnits),
  paddingRight: theme.spacing(TRACK_LABEL.insetUnits),
  fontSize: rem(theme, TRACK_LABEL.fontSize),
  fontWeight: TRACK_LABEL.fontWeight,
  color: ink,
  '&::before, &::after': {
    content: '""',
    color: ink,
    position: 'absolute',
    fontSize: rem(theme, TRACK_LABEL.fontSize),
    fontWeight: TRACK_LABEL.fontWeight,
    top: '50%',
    transform: 'translateY(-50%)',
    zIndex: 1,
  },
  ...(onText && {
    '&::before': {
      content: `"${onText}"`,
      left: theme.spacing(TRACK_LABEL.insetUnits),
      // Under the thumb while off, and on a short track over the other word: only the word of the state is drawn.
      opacity: 0,
    },
  }),
  ...(offText && {
    '&::after': {
      content: `"${offText}"`,
      right: theme.spacing(TRACK_LABEL.insetUnits),
    },
  }),
});

const trackSx = (
  theme: Theme,
  flags: SwitchFlags,
  { rest, pane, iosTrack }: SwitchColours,
  height: number,
  look: SwitchLook,
): CSSObject => {
  return {
    borderRadius: rem(theme, TRACK_RADIUS[look](height)),
    ...trackPaint(rest),
    opacity: 1,
    transition: `all ${seconds(SWITCH_TRANSITION.ms)} ${SWITCH_TRANSITION.easing}`,
    position: 'relative',
    boxShadow: look === 'ios' ? iosTrackShadow(iosTrack, (px) => rem(theme, px)) : 'none',
    ...(flags.glass && {
      backdropFilter: `blur(${rem(theme, SWITCH_GLASS.trackBlur)})`,
      border: `1px solid ${pane}`,
    }),
    ...(hasWords(flags) && trackLabels(theme, rest.ink, flags)),
  };
};

/** The ink of the ICON the control overlays on the track, which is drawn as a component rather than a style. */
export const trackInk = (theme: Theme, flags: SwitchFlags, { checked, disabled }: { checked: boolean; disabled: boolean }): string => {
  const state = coloursOf(theme, flags)[checked ? 'checked' : 'rest'];
  return disabled ? state.off.ink : state.ink;
};

export const switchSx = (theme: Theme, flags: SwitchFlags): CSSObject => {
  const colours = coloursOf(theme, flags);
  const geometry = geometryOf(flags.customSize, flags.trackWidth, flags.trackHeight);
  const look = lookOf(flags.customVariant);

  return {
    width: rem(theme, geometry.width),
    height: rem(theme, geometry.height),
    padding: 0,
    overflow: 'visible',
    ...(flags.tapSize !== undefined && TAP_THROUGH),
    '& .MuiSwitch-switchBase': switchBaseSx(theme, flags, colours, geometry, look),
    '& .MuiSwitch-thumb': thumbSx(theme, flags, colours, geometry.thumbSize, look),
    '& .MuiSwitch-track': trackSx(theme, flags, colours, geometry.height, look),
  };
};
