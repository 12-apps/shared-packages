# UserAvatar and UserMenu on native

Where the native build differs from the web one:

- `UserAvatar` and `UserMenu` take a `style` for the outer box; the web ones take none.
- The pressed avatar shows the native `Avatar`'s press feedback, not the web's hover ring: a touch screen has no hover.
