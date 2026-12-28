# SocialLoginButton and SocialLoginContainer on native

Where the native build differs from the web one:

- The brand colours are `SOCIAL_BRAND` itself: a host's `theme.uiInk.socialBrand` override reaches the web only.
- The web's hover shade is the pressed shade: a touch screen has no hover.
- An icon-only button has the label as its accessible name but no `title` tooltip: a touch screen has no hover to show one.
- Google's logo on a disabled or loading button is drawn flat in the theme's disabled ink; the web draws it black at the theme's `disabledOpacity`, which `UiTheme` does not carry.
- The logos take a `color` that draws them in one flat colour, the web's `currentColor`; without one, Apple's is drawn in the theme's text colour.
- The divider's rules are plain 3px lines in the divider colour, the web `Separator`'s default look; the native `Separator` is ported on its own (FUT-7237).
- A string `maxWidth` is a percentage or px (`'480px'`); another CSS length (`'30rem'`) means nothing to React Native, and the card keeps its 400 cap.
- `SocialLoginContainer` takes a `style` for the card; the web one takes none.
