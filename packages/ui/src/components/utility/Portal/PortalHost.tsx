import React from 'react';

import type { PortalHostProps } from './Portal.types';

/**
 * Where the native `Portal` renders. The web portals into `document.body`
 * itself, so here the host only draws its children: an app root written for
 * both renderers mounts it unchanged.
 */
export const PortalHost: React.FC<PortalHostProps> = ({ children }) => <>{children}</>;
