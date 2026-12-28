import type { UserAvatarCopy } from '../copy/utility';

/**
 * The platform-neutral contract of `UserAvatar` and `UserMenu`: no MUI, no
 * react-native. The web build (`user-avatar.tsx`) and the native one
 * (`user-avatar.native.tsx`) both read it.
 */

/** The letters an avatar shows without a portrait: two of a one-word name, else the first and last initials. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0]?.substring(0, 2).toUpperCase() ?? '';
  }
  return ((parts[0]?.charAt(0) ?? '') + (parts[parts.length - 1]?.charAt(0) ?? '')).toUpperCase();
}

export interface UserAvatarBaseProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  onClick?: () => void;
  interactive?: boolean;
  /**
   * `avatarAlt` names the image when there is no `name`. Optional: English
   * when omitted; a host passes `USER_AVATAR_COPY[locale]`.
   */
  copy?: Partial<UserAvatarCopy>;
}

export interface UserMenuBaseProps {
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
  onSignOut: () => void;
  /**
   * The card's one action. REQUIRED: this package ships no default copy, and
   * the button is the only thing on this card a host does not already supply.
   */
  copy: UserAvatarCopy;
}
