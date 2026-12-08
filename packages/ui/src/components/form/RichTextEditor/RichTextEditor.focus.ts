import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

// Whether the editor holds the focus, for its ring and the host's onFocus and
// onBlur. A format and its undo send the focus through the editor's own
// history marker (RichTextEditor.history.ts) and back.
export const useFocusState = ({
  onFocus,
  onBlur,
  markerRef,
}: {
  onFocus?: () => void;
  onBlur?: () => void;
  markerRef: React.RefObject<HTMLDivElement | null>;
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const focusedRef = useRef(false);
  const pendingFocusRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pendingFocusRef.current), []);

  // Tells the host about a focus held back below, if one is.
  const flushFocus = useCallback(() => {
    if (pendingFocusRef.current === undefined) return;
    clearTimeout(pendingFocusRef.current);
    pendingFocusRef.current = undefined;
    onFocus?.();
  }, [onFocus]);

  // Focus that only went to this editor's own undo marker and back is not a
  // blur. Focus that arrives through the marker from anywhere else (an undo
  // made in another field) is a real focus. The browser tells that other
  // field it lost the focus only once the undo is over, so the host hears this
  // focus after it, in the order a plain focus change has.
  const handleFocus = useCallback(
    (event?: React.FocusEvent<HTMLElement>) => {
      const fromMarker = event?.relatedTarget != null && event.relatedTarget === markerRef.current;
      if (fromMarker && focusedRef.current) return;
      focusedRef.current = true;
      setIsFocused(true);
      flushFocus();
      if (fromMarker) pendingFocusRef.current = setTimeout(flushFocus);
      else onFocus?.();
    },
    [onFocus, markerRef, flushFocus],
  );

  const handleBlur = useCallback(
    (event?: React.FocusEvent<HTMLElement>) => {
      if (event?.relatedTarget != null && event.relatedTarget === markerRef.current) return;
      flushFocus();
      focusedRef.current = false;
      setIsFocused(false);
      onBlur?.();
    },
    [onBlur, markerRef, flushFocus],
  );

  return { isFocused, handleFocus, handleBlur };
};
