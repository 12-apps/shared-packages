import BrokenImage from '@mui/icons-material/BrokenImage';
import Person from '@mui/icons-material/Person';
import { styled } from '@mui/material/styles/index.js';
import React, { useCallback, useEffect, useState } from 'react';

import {
  AVATAR_DEFAULTS,
  contentTypeOf,
  pickAvatarContent,
  type AvatarContentPick,
} from './Avatar.helpers';
import type { MarkedAvatar } from './Avatar.mark';
import { GROUP_MAX, GROUP_OVERLAP, GROUP_HOVER, BORDER_WIDTH, FOCUS_RING } from './Avatar.metrics';
import type { AvatarProps, ContentType } from './Avatar.types';
import { rem } from '../../../tokens/relative';
import { AvatarView, type AvatarViewProps } from './Avatar.view';
import { EN_US_AVATAR_LABELS } from '../../../copy/en-US.avatar';

/** The node behind the winning content slot; the pick itself is shared. */
function resolveContent(args: {
  children?: React.ReactNode;
  fallback?: React.ReactNode;
  icon?: React.ReactNode;
  imageError: boolean;
  showFallbackOnError: boolean;
}): { content: React.ReactNode; contentType: ContentType } {
  const { children, fallback, icon, imageError, showFallbackOnError } = args;
  const pick = pickAvatarContent({
    hasChildren: Boolean(children),
    hasFallback: Boolean(fallback),
    hasIcon: Boolean(icon),
    imageError,
    showFallbackOnError,
  });
  const NODES: Record<AvatarContentPick, React.ReactNode> = {
    children,
    fallback,
    icon,
    broken: <BrokenImage />,
    default: <Person />,
  };
  return { content: NODES[pick], contentType: contentTypeOf(pick) };
}

/** Fades the avatar in after `animationDelay`ms. */
function useMountedFade(animationDelay: number): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), animationDelay);
    return () => window.clearTimeout(timer);
  }, [animationDelay]);
  return mounted;
}

interface ImageState {
  imageError: boolean;
  imageLoading: boolean;
  handleImageError: React.ReactEventHandler;
  handleImageLoad: () => void;
}

/**
 * Tracks the image's load lifecycle. `imageLoading` starts true whenever there is
 * a `src` and clears on load/error. Two sources report it: the `<img>`'s own
 * events (wired via `slotProps.img` in the view, since load/error don't bubble to
 * the root), and a probe of the same src. The probe is needed because MUI's
 * Avatar runs its own probe and, once that one errors, stops rendering the
 * `<img>` — whose error event then never fires, leaving the avatar blank under
 * the spinner forever (FUT-4467). Whichever reports first wins.
 */
function useImageState(src: string | undefined, onError?: React.ReactEventHandler): ImageState {
  const [imageError, setImageError] = useState(false);
  const [imageLoading, setImageLoading] = useState(!!src);

  useEffect(() => {
    setImageError(false);
    setImageLoading(!!src);
    if (!src || typeof Image === 'undefined') return undefined;
    let current = true;
    const probe = new Image();
    probe.onload = () => {
      if (current) setImageLoading(false);
    };
    probe.onerror = () => {
      if (!current) return;
      setImageError(true);
      setImageLoading(false);
    };
    probe.src = src;
    return () => {
      current = false;
    };
  }, [src]);

  const handleImageError = useCallback<React.ReactEventHandler>(
    (event) => {
      setImageError(true);
      setImageLoading(false);
      onError?.(event);
    },
    [onError],
  );

  const handleImageLoad = useCallback(() => setImageLoading(false), []);

  return { imageError, imageLoading, handleImageError, handleImageLoad };
}

/** Normalizes props (defaults + rest passthrough) and derives everything the view needs. */
function useAvatarModel(raw: AvatarProps, ref: React.Ref<HTMLDivElement>): AvatarViewProps {
  const {
    variant,
    size,
    glow,
    pulse,
    status,
    fallback,
    icon,
    bordered,
    color,
    fill,
    src,
    alt,
    children,
    loading,
    onError,
    onClick,
    interactive,
    showFallbackOnError,
    animationDelay,
    className,
    dataTestId,
    // React Native's spelling of the same id; it names the component on both
    // sides and must not reach the DOM as an attribute.
    testID,
    ...rest
  } = { ...AVATAR_DEFAULTS, ...raw };

  const mounted = useMountedFade(animationDelay);
  const { imageError, imageLoading, handleImageError, handleImageLoad } = useImageState(src, onError);
  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => onClick?.(event),
    [onClick],
  );
  const { content, contentType } = resolveContent({
    children,
    fallback,
    icon,
    imageError,
    showFallbackOnError,
  });

  return {
    mounted,
    variant,
    size,
    color,
    fill,
    glow,
    pulse,
    bordered,
    showSpinner: loading || imageLoading,
    imageError,
    clickable: interactive || !!onClick,
    imgSrc: imageError ? undefined : src,
    alt,
    ariaLabel: (rest['aria-label'] as string) || alt || EN_US_AVATAR_LABELS.name,
    content,
    contentType,
    className,
    dataTestId: testID ?? dataTestId,
    status,
    forwardedRef: ref,
    onClick: handleClick,
    handleImageError,
    handleImageLoad,
    rest,
  };
}

export const Avatar = React.forwardRef<HTMLDivElement, AvatarProps>((props, ref) => (
  <AvatarView {...useAvatarModel(props, ref)} />
));

Avatar.displayName = 'Avatar';
(Avatar as MarkedAvatar).ours12AppsAvatar = Avatar;

const AvatarGroupContainer = styled('div')<{ overlap?: number }>(({ theme, overlap = GROUP_OVERLAP }) => ({
  display: 'flex',
  alignItems: 'center',
  '& > *': {
    marginLeft: rem(theme, -overlap),
    transition: 'all 0.3s ease',
    position: 'relative',
    border: `${rem(theme, BORDER_WIDTH)} solid ${theme.palette.background.paper}`,
    '&:hover': {
      zIndex: 100,
      transform: `scale(${GROUP_HOVER.scale}) translateY(${rem(theme, -GROUP_HOVER.lift)})`,
    },
    '&:first-of-type': {
      marginLeft: 0,
    },
  },
  // The ring of a focused avatar lies over the one beside it: a band of the card's paper under it keeps it legible there.
  '& .MuiAvatar-root:focus-visible': {
    boxShadow: `0 0 0 ${rem(theme, FOCUS_RING.offset + FOCUS_RING.width + BORDER_WIDTH)} ${theme.palette.background.paper} !important`,
  },
}));

// Export AvatarGroup for grouped avatars
export const AvatarGroup: React.FC<{
  children: React.ReactNode;
  max?: number;
  overlap?: number;
  className?: string;
  dataTestId?: string;
}> = ({ children, max = GROUP_MAX, overlap = GROUP_OVERLAP, className, dataTestId }) => {
  const childrenArray = React.Children.toArray(children);
  const visibleChildren = max ? childrenArray.slice(0, max) : childrenArray;
  const remainingCount = childrenArray.length - visibleChildren.length;

  return (
    <AvatarGroupContainer overlap={overlap} className={className} data-testid={dataTestId}>
      {visibleChildren}
      {remainingCount > 0 && (
        <Avatar
          size={(visibleChildren[0] as React.ReactElement<AvatarProps>)?.props?.size || 'md'}
          color="neutral"
          fallback={`+${remainingCount}`}
          bordered
          dataTestId={dataTestId ? `${dataTestId}-overflow` : undefined}
        />
      )}
    </AvatarGroupContainer>
  );
};

AvatarGroup.displayName = 'AvatarGroup';
