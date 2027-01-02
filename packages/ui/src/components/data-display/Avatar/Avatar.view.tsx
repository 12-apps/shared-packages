import MuiAvatar from '@mui/material/Avatar/index.js';
import Badge from '@mui/material/Badge/index.js';
import Fade from '@mui/material/Fade/index.js';
import { useTheme, styled } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { pulseAnimation, rotateAnimation, scaleInAnimation, shimmerAnimation } from './Avatar.animations';
import { fillInk } from './Avatar.ink';
import {
  AVATAR_SIZES,
  AVATAR_TRANSITION_EASING,
  AVATAR_TRANSITION_MS,
  ACTIVE_SCALE,
  BORDER_HALO_ALPHA,
  BORDER_WIDTH,
  FADE_MS,
  FOCUS_RING,
  GLOW,
  HOVER,
  LOADING_OVERLAY,
  PULSE,
  ROUNDED_RADIUS_UNITS,
  SCALE_IN_MS,
  SHIMMER,
  SPINNER,
  STATUS_DOT,
  avatarErrorPaint,
  spinnerMark,
  statusMark,
} from './Avatar.metrics';
import { avatarPaint, avatarRest, avatarRole } from './Avatar.paint';
import type { AvatarSize, AvatarStatus, ContentType } from './Avatar.types';
import { resolveContrast } from '../../../tokens/contrast.core';
import { glassOf, paneOf } from '../../../tokens/glass';
import { neutralTones } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { type PaintedRole, roleGradient, roleHalo, roleWash } from '../../../tokens/role-paint';
import { markHere } from '../../../tokens/words-on-fill';
import { glowBrightness } from '../../form/Button/Button.hover';

export type { ContentType };

// Read from the shared metrics, not restated: the native `Avatar` reads the
// same table, so the two renderers cannot disagree on a box. Design px; every
// read below draws it through the type scale.
/** The failed portrait's fill and ink, held at the theme's number (see `avatarErrorPaint`). */
const errorPaint = (theme: Theme) => avatarErrorPaint(theme, theme.palette.error.main, theme.palette.error.contrastText);

const boxPx = (size: AvatarSize): number => (AVATAR_SIZES[size] || AVATAR_SIZES.md).box;

/** The square box, as rem through the theme. */
const boxStyles = (theme: Theme, size: AvatarSize): CSSObject => {
  const side = rem(theme, boxPx(size));
  return { width: side, height: side };
};

/** The glyph size in design px, read through the type scale where it is drawn. */
const glyphPx = (size: AvatarSize): number => (AVATAR_SIZES[size] || AVATAR_SIZES.md).fontSize;

/** The native half's four decisions (`statusColor`), in MUI's names for the roles. */
const getStatusColor = (status: AvatarStatus, theme: Theme): string => {
  const { success, warning, error } = theme.palette;
  return statusMark(theme, status, { online: success, away: warning, busy: error }, neutralTones(theme).muted);
};

/** What an avatar is painted in now: a failed portrait's colours, else the host's `fill` or the accent, and the ink that reads on it. */
const paintNow = (theme: Theme, { color, fill, imageError }: Pick<AvatarViewProps, 'color' | 'fill' | 'imageError'>): { ground: string; words: string } => {
  const { ground, words } = avatarPaint(theme, color);
  const failed = errorPaint(theme);
  return imageError ? { ground: failed.fill, words: failed.ink } : { ground: fill ?? ground, words: fillInk(theme, words, fill) };
};

/** `brightness(look)`, as far as the words still read on the disc it lights up. */
const litBy = (theme: Theme, look: number, { ground, words }: ReturnType<typeof paintNow>): string =>
  `brightness(${glowBrightness(look, words, [ground], [ground], resolveContrast(theme.contrast).text)})`;

/** Hover/active lift, only when the avatar is interactive. */
const interactiveStyles = (theme: Theme, interactive: boolean | undefined, role: PaintedRole, now: ReturnType<typeof paintNow>): CSSObject =>
  interactive
    ? {
        '&:hover': {
          transform: `scale(${HOVER.scale}) translateY(${rem(theme, -HOVER.lift)})`,
          boxShadow: `0 ${rems(theme, HOVER.shadowY, HOVER.shadowBlur)} ${roleHalo(role, HOVER.shadowAlpha)}`,
          filter: litBy(theme, HOVER.brightness, now),
          zIndex: 10,
        },
        '&:active': { transform: `scale(${ACTIVE_SCALE})` },
      }
    : {};

/** Shimmer gradient while the image loads. */
const loadingStyles = (isLoading: boolean | undefined, role: PaintedRole): CSSObject =>
  isLoading
    ? {
        background: roleGradient(90, ...[SHIMMER.fromAlpha, SHIMMER.toAlpha, SHIMMER.fromAlpha].map((share) => roleHalo(role, share))),
        backgroundSize: '200% 100%',
        animation: `${shimmerAnimation} ${SHIMMER.durationMs / 1000}s ease-in-out infinite`,
      }
    : {};

/** Corner radius per shape variant (circle/status are round). */
const variantRadius = (variant: string | undefined, theme: Theme): CSSObject => {
  if (variant === 'square') return { borderRadius: 0 };
  if (variant === 'rounded') return { borderRadius: theme.spacing(ROUNDED_RADIUS_UNITS) };
  return { borderRadius: '50%' };
};

/** Paper ring when bordered (e.g. inside an AvatarGroup). */
const borderedStyles = (bordered: boolean | undefined, theme: Theme): CSSObject =>
  bordered
    ? {
        border: `${rem(theme, BORDER_WIDTH)} solid ${theme.palette.background.paper}`,
        boxShadow: `0 0 0 ${rem(theme, 1)} ${glassOf(paneOf(theme.palette.divider, BORDER_HALO_ALPHA))}`,
      }
    : {};

/** Glow adds the halo; pulse adds the expanding ring — either or both. */
const glowPulseStyles = (
  theme: Theme,
  glow: boolean | undefined,
  pulse: boolean | undefined,
  [main, role, now]: readonly [string, PaintedRole, ReturnType<typeof paintNow>],
): CSSObject => {
  const styles: CSSObject = {};
  if (glow) {
    styles.boxShadow = `0 0 ${rems(theme, GLOW.blur, GLOW.spread)} ${roleHalo(role, GLOW.alpha)} !important`;
    styles.filter = litBy(theme, GLOW.brightness, now);
  }
  if (pulse) {
    styles.position = 'relative';
    styles['&::after'] = {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: '100%',
      height: '100%',
      borderRadius: 'inherit',
      transform: 'translate(-50%, -50%)',
      backgroundColor: main,
      opacity: PULSE.alpha,
      animation: `${pulseAnimation(theme)} ${PULSE.durationMs / 1000}s infinite`,
      pointerEvents: 'none',
      zIndex: -1,
    };
  }
  return styles;
};

/** A failed portrait's, whatever the host chose. */
const failedPaint = (theme: Theme): CSSObject => {
  const { fill, ink } = errorPaint(theme);
  return { backgroundColor: fill, color: ink };
};

// The view's own props, in one prop: one name to keep off the element.
const StyledAvatar = styled(MuiAvatar, { shouldForwardProp: (prop) => prop !== 'look' })<{ look: AvatarViewProps }>(
  ({ theme, look: { variant, size, color, fill, glow, pulse, bordered, showSpinner, imageError, clickable } }) => {
    const { ground, words } = avatarPaint(theme, color);
    const role = avatarRole(theme, color);
    const now = paintNow(theme, { color, fill, imageError });
    return {
      ...boxStyles(theme, size),
      fontSize: rem(theme, glyphPx(size)),
      transition: `all ${AVATAR_TRANSITION_MS / 1000}s ${AVATAR_TRANSITION_EASING}`,
      position: 'relative',
      overflow: 'visible',
      animation: `${scaleInAnimation} ${SCALE_IN_MS / 1000}s ease-out`,
      cursor: clickable ? 'pointer' : 'default',
      ...(imageError ? failedPaint(theme) : avatarRest(theme, { ground, words }, fill)),
      ...interactiveStyles(theme, clickable, role, now),
      ...loadingStyles(showSpinner, role),
      ...variantRadius(variant, theme),
      ...borderedStyles(bordered, theme),
      ...glowPulseStyles(theme, glow, pulse, [ground, role, now]),
      '&:focus-visible': {
        outline: `${rem(theme, FOCUS_RING.width)} solid ${markHere(theme, role)}`,
        outlineOffset: rem(theme, FOCUS_RING.offset),
      },
    };
  },
);

/** `disc` is what the avatar paints under the overlay, and `variant` the shape it covers. */
const LoadingOverlay = styled('div', { shouldForwardProp: (prop) => prop !== 'disc' && prop !== 'variant' })<{ size: AvatarSize; disc: string; variant: string }>(({ theme, size, disc, variant }) => {
  const box = boxPx(size);
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    ...boxStyles(theme, size),
    ...variantRadius(variant, theme),
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glassOf(paneOf(theme.palette.background.paper, LOADING_OVERLAY.paperAlpha)),
    backdropFilter: `blur(${rem(theme, LOADING_OVERLAY.blur)})`,
    '& .loading-spinner': {
      width: rem(theme, box * SPINNER.scale),
      height: rem(theme, box * SPINNER.scale),
      border: `${rem(theme, SPINNER.ringWidth)} solid ${roleWash(theme.palette.primary, SPINNER.trackAlpha)}`,
      borderTopColor: spinnerMark(theme, theme.palette.primary, disc),
      borderRadius: '50%',
      animation: `${rotateAnimation} ${SPINNER.durationMs / 1000}s linear infinite`,
    },
  };
});

const StatusBadge = styled(Badge, {
  shouldForwardProp: (prop) => !['statusColor', 'avatarSize'].includes(prop as string),
})<{
  statusColor: string;
  avatarSize?: AvatarSize;
}>(({ theme, statusColor, avatarSize = 'md' }) => {
  const badgeSize = rem(theme, Math.max(STATUS_DOT.min, boxPx(avatarSize) * STATUS_DOT.scale));

  return {
    '& .MuiBadge-badge': {
      backgroundColor: statusColor,
      color: statusColor,
      width: badgeSize,
      height: badgeSize,
      borderRadius: '50%',
      border: `${rem(theme, STATUS_DOT.borderWidth)} solid ${theme.palette.background.paper}`,
      '&::after': {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        borderRadius: '50%',
        backgroundColor: 'currentColor',
        content: '""',
      },
    },
  };
});

export interface AvatarViewProps {
  mounted: boolean;
  variant: string;
  size: AvatarSize;
  color: string;
  fill?: string;
  glow: boolean;
  pulse: boolean;
  bordered: boolean;
  showSpinner: boolean;
  imageError: boolean;
  clickable: boolean;
  imgSrc?: string;
  alt?: string;
  ariaLabel: string;
  content: React.ReactNode;
  contentType: ContentType;
  className?: string;
  dataTestId?: string;
  status?: AvatarStatus;
  forwardedRef: React.Ref<HTMLDivElement>;
  onClick: (event: React.MouseEvent<HTMLDivElement>) => void;
  handleImageError: React.ReactEventHandler;
  handleImageLoad: () => void;
  rest: Record<string, unknown>;
}

/** The avatar box itself: the styled MUI avatar plus the loading overlay. */
function AvatarSurface(props: AvatarViewProps): React.JSX.Element {
  const { showSpinner, dataTestId, clickable } = props;
  const theme = useTheme();
  const testId = (suffix: string): string | undefined =>
    dataTestId ? `${dataTestId}-${suffix}` : undefined;

  return (
    <Fade in={props.mounted} timeout={FADE_MS}>
      <div style={{ position: 'relative', display: 'inline-block' }}>
        <StyledAvatar
          ref={props.forwardedRef}
          className={props.className}
          look={props}
          src={props.imgSrc}
          alt={props.alt}
          onClick={props.onClick}
          tabIndex={clickable ? 0 : undefined}
          role={clickable ? 'button' : undefined}
          aria-label={props.ariaLabel}
          data-testid={dataTestId}
          {...props.rest}
          // Load/error fire on the inner <img>, not the root — and don't bubble.
          // Wiring them via the img slot lets `imageLoading` actually clear (else
          // the spinner overlays the avatar forever whenever `src` is set). Keep
          // after {...props.rest} so a consumer-supplied slotProps can't override
          // and detach these handlers.
          slotProps={{ img: { onError: props.handleImageError, onLoad: props.handleImageLoad } }}
        >
          {showSpinner ? null : (
            <span data-testid={testId(props.contentType)}>{props.content}</span>
          )}
        </StyledAvatar>
        {showSpinner && (
          <LoadingOverlay size={props.size} variant={props.variant} disc={props.fill ?? avatarPaint(theme, props.color).ground} data-testid={testId('loading')}>
            <div className="loading-spinner" data-testid={testId('loading-spinner')} />
          </LoadingOverlay>
        )}
      </div>
    </Fade>
  );
}

/** Presentational avatar: the surface, wrapped in a status dot badge when requested. */
export function AvatarView(props: AvatarViewProps): React.JSX.Element {
  const theme = useTheme();
  const surface = <AvatarSurface {...props} />;

  if (props.variant === 'status' && props.status) {
    return (
      <StatusBadge
        overlap="circular"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        variant="dot"
        statusColor={getStatusColor(props.status, theme)}
        avatarSize={props.size}
        data-testid={props.dataTestId ? `${props.dataTestId}-badge` : undefined}
      >
        {surface}
      </StatusBadge>
    );
  }

  return surface;
}
