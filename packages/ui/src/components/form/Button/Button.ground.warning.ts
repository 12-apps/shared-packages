import * as React from 'react';

/**
 * A `ground` that cannot be measured leaves the button's own colours, whose
 * contrast nobody checked: said once per button, in development only.
 * Renderer-free: both `Button`s call it with the colour they could not read.
 */
export function useUnmeasuredGroundWarning(color: string | undefined): void {
  React.useEffect(() => {
    const development = typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';
    if (color === undefined || !development) return;
    // eslint-disable-next-line no-console -- a config warning has no other channel.
    console.warn(
      `Button: \`ground\` cannot be measured against \`${color}\`, so the button keeps its own colours. ` +
        'Give the theme an opaque colour there, written in hex, RGB or HSL.',
    );
  }, [color]);
}

/** {@link useUnmeasuredGroundWarning} as an element, so a `ground` brings its warning with it and `Button` holds none. */
export function UnmeasuredGround({ color }: { color: string | undefined }): null {
  useUnmeasuredGroundWarning(color);
  return null;
}
