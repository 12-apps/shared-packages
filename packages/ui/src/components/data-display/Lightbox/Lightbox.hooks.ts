import { useTheme } from '@mui/material/styles/index.js';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { minSwipeDistance, WHEEL_ZOOM_FACTOR } from './Lightbox.constants';
import { autoplayInterval, clampIndex, clampZoom, isImageItem, landingIndex, zoomedIn, zoomedOut } from './Lightbox.logic';
import { classifySwipe } from '../../../utils/swipe';
import type { LightboxItem, LightboxProps } from './Lightbox.types';

// Images are fetched once and remembered, so stepping back to one is instant.
export const usePreloader = () => {
  const [preloadedImages, setPreloadedImages] = useState<Set<string>>(new Set());

  return useCallback(
    (src: string) => {
      if (preloadedImages.has(src)) return;

      const img = new window.Image();
      img.onload = () => setPreloadedImages((prev) => new Set([...prev, src]));
      img.src = src;
    },
    [preloadedImages],
  );
};

export interface ZoomState {
  zoomLevel: number;
  panOffset: { x: number; y: number };
  setZoomLevel: React.Dispatch<React.SetStateAction<number>>;
  resetZoom: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

export const useZoomState = (): ZoomState => {
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });

  const resetZoom = useCallback(() => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
  }, []);

  const zoomIn = useCallback(() => setZoomLevel(zoomedIn), []);
  const zoomOut = useCallback(() => setZoomLevel(zoomedOut), []);

  return { zoomLevel, panOffset, setZoomLevel, resetZoom, zoomIn, zoomOut };
};

export const useWheelZoom = ({
  enabled,
  setZoomLevel,
}: {
  enabled: boolean;
  setZoomLevel: React.Dispatch<React.SetStateAction<number>>;
}) =>
  useCallback(
    (event: React.WheelEvent) => {
      if (!enabled) return;

      event.preventDefault();
      // Scrolling up (negative deltaY) zooms in.
      setZoomLevel((prev) => clampZoom(prev + event.deltaY * -WHEEL_ZOOM_FACTOR));
    },
    [enabled, setZoomLevel],
  );

export const useNavigation = ({
  items,
  loop,
  startIndex,
  resetZoom,
  preloadImage,
}: {
  items: LightboxItem[];
  loop: boolean;
  startIndex: number;
  resetZoom: () => void;
  preloadImage: (src: string) => void;
}) => {
  const [currentIndex, setCurrentIndex] = useState(clampIndex(startIndex, items.length));

  const goToIndex = useCallback(
    (index: number) => {
      if (items.length === 0) return;

      const newIndex = landingIndex(index, items.length, loop);

      setCurrentIndex(newIndex);
      resetZoom();

      // Fetch the neighbours so a step in either direction shows immediately.
      [items[newIndex - 1], items[newIndex + 1]]
        .filter(isImageItem)
        .forEach((item) => preloadImage(item.src));
    },
    [items, loop, resetZoom, preloadImage],
  );

  const next = useCallback(() => {
    if (currentIndex < items.length - 1 || loop) goToIndex(currentIndex + 1);
  }, [currentIndex, items.length, loop, goToIndex]);

  const prev = useCallback(() => {
    if (currentIndex > 0 || loop) goToIndex(currentIndex - 1);
  }, [currentIndex, loop, goToIndex]);

  return { currentIndex, goToIndex, next, prev };
};

export const useAutoplay = ({
  isOpen,
  autoplay,
  itemCount,
  currentIndex,
  next,
}: {
  isOpen: boolean;
  autoplay: LightboxProps['autoplay'];
  itemCount: number;
  currentIndex: number;
  next: () => void;
}) => {
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!isAutoPlaying || !autoplay || itemCount <= 1) return;

    timerRef.current = window.setTimeout(next, autoplayInterval(autoplay));

    return () => window.clearTimeout(timerRef.current);
  }, [isAutoPlaying, autoplay, currentIndex, next, itemCount]);

  // Opening a gallery with more than one item starts the slideshow.
  useEffect(() => {
    setIsAutoPlaying(Boolean(isOpen && autoplay && itemCount > 1));
  }, [isOpen, autoplay, itemCount]);

  const stopAutoplay = useCallback(() => {
    setIsAutoPlaying(false);
    window.clearTimeout(timerRef.current);
  }, []);

  return { isAutoPlaying, setIsAutoPlaying, stopAutoplay };
};

export const useLightboxKeyboard = ({
  isOpen,
  showControls,
  autoplay,
  close,
  prev,
  next,
  setIsAutoPlaying,
}: {
  isOpen: boolean;
  showControls: boolean;
  autoplay: LightboxProps['autoplay'];
  close: () => void;
  prev: () => void;
  next: () => void;
  setIsAutoPlaying: React.Dispatch<React.SetStateAction<boolean>>;
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const arrows: Record<string, () => void> = { ArrowLeft: prev, ArrowRight: next };

    const handleKeyDown = (event: { key: string; preventDefault: () => void }) => {
      if (event.key === 'Escape') {
        close();
        return;
      }

      const arrow = arrows[event.key];
      if (arrow && showControls) {
        event.preventDefault();
        arrow();
        return;
      }

      if (event.key === ' ') {
        event.preventDefault();
        if (autoplay) setIsAutoPlaying((playing) => !playing);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showControls, close, prev, next, autoplay, setIsAutoPlaying]);
};

// Horizontal swipes step through the gallery; a downward swipe dismisses it.
export const useSwipe = ({
  prev,
  next,
  close,
}: {
  prev: () => void;
  next: () => void;
  close: () => void;
}) => {
  const theme = useTheme();
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = useCallback((event: React.TouchEvent) => {
    const touch = event.touches.length === 1 ? event.touches[0] : undefined;
    if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }, []);

  const handleTouchEnd = useCallback(
    (event: React.TouchEvent) => {
      const start = touchStartRef.current;
      const touch = event.changedTouches[0];
      touchStartRef.current = null;
      if (!start || !touch) return;

      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;
      const direction = classifySwipe({ deltaX, deltaY, distance: minSwipeDistance(theme) });

      if (direction === 'right') prev();
      else if (direction === 'left') next();
      else if (direction === 'down') close();
    },
    [prev, next, close, theme],
  );

  return { handleTouchStart, handleTouchEnd };
};
