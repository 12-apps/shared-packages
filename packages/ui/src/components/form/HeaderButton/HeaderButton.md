# HeaderButton

A page-header action that adapts to width. Below `collapseBelow` (`md`) it draws
only its icon, so several fit one line on a phone; from there up, the icon and
the label. Its accessible name is `text` in both, so pass a string.

```tsx
<HeaderButton text="Voltar" icon={backIcon} variant="text" color="inherit" onClick={onBack} />
```

| prop | what it does | default |
|---|---|---|
| `text` | the label and the accessible name | required |
| `icon` | the leading icon, always visible | required |
| `variant` | `contained`, `outlined` or `text` | `contained` |
| `color` | a palette colour, or `inherit` | `primary` |
| `disabled`, `onClick`, `dataTestId` | as on a button | |
| `data-panel-dismiss` | marks the panel's own Fechar or Voltar: a `StackedModal` panel then gives it no first focus. Web only; native ignores it | |
| `endIcon` | a trailing icon, always visible, such as a menu's chevron | |
| `collapseBelow` | the breakpoint the label shows from: `sm`, `md` or `lg` | `md` |
| `aria-haspopup`, `aria-expanded` | what the button opens, and whether it is open | |
| `fullWidth` | web only | |

On React Native see [NATIVE-NOTES.md](./NATIVE-NOTES.md). The icon is the
caller's element and draws in the colour it is given.
