import * as React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export type AnnounceLevel = 'assertive' | 'polite';

/**
 * The words inside a node, read through its elements: `Salvo em <b>Mesa 4</b>`
 * is "Salvo em Mesa 4". A component that takes its text by another prop says
 * nothing here, because only `children` can be read without rendering it.
 */
export function nodeText(node: React.ReactNode): string {
  return React.Children.toArray(node)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') return String(child);
      if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return '';
      return nodeText(child.props.children);
    })
    .join('');
}

/**
 * A LIVE REGION'S OTHER HALF: iOS.
 *
 * Android reads `aria-live` (`accessibilityLiveRegion`) and the browser reads
 * the role, but VoiceOver has no live region in React Native, so the words are
 * spoken outright when they appear and again when they change. `polite` waits
 * for what is being said; `assertive` interrupts it.
 */
export function useAnnouncement(text: string, level: AnnounceLevel): void {
  React.useEffect(() => {
    if (Platform.OS !== 'ios' || text.trim() === '') return;
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: level === 'polite' });
  }, [text, level]);
}
