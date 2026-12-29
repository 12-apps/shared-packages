import MuiAvatar from '@mui/material/Avatar/index.js';
import Badge from '@mui/material/Badge/index.js';
import Fade from '@mui/material/Fade/index.js';
import { useTheme, styled } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { pulseAnimation, rotateAnimation, scaleInAnimation, shimmerAnimation } from './Avatar.animations';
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
  brandAccent,
} from './Avatar.metrics';
import type { AvatarSize, AvatarStatus, ContentType } from './Avatar.types';
import { glassOf } from '../../../tokens/glass';
import { controlNeutral, neutralTones } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { type PaintedRole, roleGradient, roleHalo, roleMark, roleWash } from '../../../tokens/role-paint';

export type { ContentType };


/** An accent's role, with the ink of the initials on it. */
interface PaletteLike extends PaintedRole {
  contrastText: string;
}

const getColorFromTheme = (theme: Theme, color: string): PaletteLike => {
  const neutral = controlNeutral(theme);
  const colorMap: Record<string, PaletteLike> = {
    primary: brandAccent(theme, 'primary', theme.palette.primary),
    secondary: brandAccent(theme, 'secondary', theme.palette.secondary),
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    // `danger`, not `error`. This map was keyed on MUI's word while the prop
    // took the house one, so `danger` matched nothing and fell through to
    // primary — a red avatar rendering blue, silently.
    danger: theme.palette.error,
    neutral: { main: neutral.main, contrastText: neutral.contrastText },
  };

  return colorMap[color] || brandAccent(theme, 'primary', theme.palette.primary);
};

// Read from the shared metrics, not restated: the native `Avatar` reads the
// same table, so the two renderers cannot disagree on a box. Design px; every
// read below draws it through the type scale.
/** The failed portrait's fill and ink, held at AA (see `avatarErrorPaint`). */
const errorPaint = (theme: Theme) => avatarErrorPaint(theme.palette.error.main, theme.palette.error.contrastText);

const boxPx = (size: AvatarSize): number => (AVATAR_SIZES[size] || AVATAR_SIZES.md).box;

/** The square box, as rem through the theme. */
const boxStyles = (theme: Theme, size: AvatarSize): CSSObject => {
  const side = rem(theme, boxPx(size));
  return { width: side, height: side };
};

/** The glyph size in design px, read through the type scale where it is drawn. */
const glyphPx = (size: AvatarSize): number => (AVATAR_SIZES[size] || AVATAR_SIZES.md).fontSize;

const getStatusColor = (status: AvatarStatus, theme: Theme): string => {
  // The same four decisions the native half reads out of `Avatar.metrics`,
  // against MUI's `Theme` rather than the shared one.
  const statusColorMap: Record<AvatarStatus, string> = {
    online: theme.palette.success.main,
    offline: neutralTones(theme).muted,
    away: theme.palette.warning.main,
    busy: theme.palette.error.main,
  };

  return statusColorMap[status] || statusColorMap.offline;
};

/** Hover/active lift, only when the avatar is interactive. */
const interactiveStyles = (theme: Theme, interactive: boolean | undefined, role: PaintedRole): CSSObject =>
  interactive
    ? {
        '&:hover': {
          transform: `scale(${HOVER.scale}) translateY(${rem(theme, -HOVER.lift)})`,
          boxShadow: `0 ${rems(theme, HOVER.shadowY, HOVER.shadowBlur)} ${roleHalo(role, HOVER.shadowAlpha)}`,
          filter: `brightness(${HOVER.brightness})`,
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
        boxShadow: `0 0 0 ${rem(theme, 1)} ${glassOf({ color: theme.palette.divider, share: BORDER_HALO_ALPHA })}`,
      }
    : {};

/** Glow adds the halo; pulse adds the expanding ring — either or both. */
const glowPulseStyles = (
  theme: Theme,
  glow: boolean | undefined,
  pulse: boolean | undefined,
  role: PaintedRole,
): CSSObject => {
  const styles: CSSObject = {};
  if (glow) {
    styles.boxShadow = `0 0 ${rems(theme, GLOW.blur, GLOW.spread)} ${roleHalo(role, GLOW.alpha)} !important`;
    styles.filter = `brightness(${GLOW.brightness})`;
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
      backgroundColor: role.main,
      opacity: PULSE.alpha,
      animation: `${pulseAnimation(theme)} ${PULSE.durationMs / 1000}s infinite`,
      pointerEvents: 'none',
      zIndex: -1,
    };
  }
  return styles;
};

// The view's own props, in one prop: one name to keep off the element.
const StyledAvatar = styled(MuiAvatar, { shouldForwardProp: (prop) => prop !== 'look' })<{ look: AvatarViewProps }>(
  ({ theme, look: { variant, size, color, glow, pulse, bordered, showSpinner, imageError, clickable } }) => {
    const palette = getColorFromTheme(theme, color);
    return {
      ...boxStyles(theme, size),
      fontSize: rem(theme, glyphPx(size)),
      transition: `all ${AVATAR_TRANSITION_MS / 1000}s ${AVATAR_TRANSITION_EASING}`,
      position: 'relative',
      overflow: 'visible',
      animation: `${scaleInAnimation} ${SCALE_IN_MS / 1000}s ease-out`,
      cursor: clickable ? 'pointer' : 'default',
      backgroundColor: imageError ? errorPaint(theme).fill : palette.main,
      color: imageError ? errorPaint(theme).ink : palette.contrastText,
      ...interactiveStyles(theme, clickable, palette),
      ...loadingStyles(showSpinner, palette),
      ...variantRadius(variant, theme),
      ...borderedStyles(bordered, theme),
      ...glowPulseStyles(theme, glow, pulse, palette),
      '&:focus-visible': {
        outline: `${rem(theme, FOCUS_RING.width)} solid ${roleMark(theme, palette)}`,
        outlineOffset: rem(theme, FOCUS_RING.offset),
      },
    };
  },
);

const LoadingOverlay = styled('div')<{ size: AvatarSize }>(({ theme, size }) => {
  const box = boxPx(size);
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    ...boxStyles(theme, size),
    borderRadius: 'inherit',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glassOf({ color: theme.palette.background.paper, share: LOADING_OVERLAY.paperAlpha }),
    backdropFilter: `blur(${rem(theme, LOADING_OVERLAY.blur)})`,
    '& .loading-spinner': {
      width: rem(theme, box * SPINNER.scale),
      height: rem(theme, box * SPINNER.scale),
      border: `${rem(theme, SPINNER.ringWidth)} solid ${roleWash(theme.palette.primary, SPINNER.trackAlpha)}`,
      borderTopColor: roleMark(theme, theme.palette.primary),
      borderRadius: '50%',
      animation: `${rotateAnimation} ${SPINNER.durationMs / 1000}s linear infinite`,
    },
  };
});

const StatusBadge = styled(Badge, {
  shouldForwardProp: (prop) => !['statusColor', 'avatarSize'].includes(prop as string),
})<{
  statusColor?: string;
  avatarSize?: AvatarSize;
}>(({ theme, statusColor, avatarSize = 'md' }) => {
  const badgeSize = rem(theme, Math.max(STATUS_DOT.min, boxPx(avatarSize) * STATUS_DOT.scale));

  return {
    '& .MuiBadge-badge': {
      backgroundColor: statusColor || theme.palette.success.main,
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
        backgroundColor: 'inherit',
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
          <LoadingOverlay size={props.size} data-testid={testId('loading')}>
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
