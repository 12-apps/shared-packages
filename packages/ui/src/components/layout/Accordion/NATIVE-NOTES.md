# Accordion on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- Only the shared props, `style` and the host view's own are taken: MUI's `sx`, `slots`, `slotProps`, `TransitionComponent`, `TransitionProps` and `square` are web-only, and so are `className` and `classes`, because a device has no CSS classes.
- `glass` and `AccordionActions` paint their paper wash without the backdrop blur — React Native has no backdrop filter.
- Hover has no touch equivalent: what the web changes on `:hover` (wash, border, shadow, the icon's ink) is applied while the summary is PRESSED, without the lift, and the 1px hover lift of an action is left out.
- Opening shows the content at full height at once, with the web's 400ms fade and 8px rise; the web also animates the height. Closing is immediate. A panel's border, shadow and wash change without the web's 300ms transition; the icon's half turn keeps it.
- A view does not know its siblings, and MUI reads them in CSS: a `bordered` or `separated` panel keeps its bottom margin when it is the last one (`style={{ marginBottom: 0 }}` drops it), and `default` panels round all their corners, with no line between two of them. No open panel takes MUI's 16px margin around it, so `disableGutters` has only the header's growth to stop.
- The summary is a button with an expanded state and is not wrapped in the web's `h3`.
- A disabled summary is a disabled button: it takes no press and no focus. The web's only refuses the pointer (`pointer-events: none`) and stays an enabled button.
- MUI's own lengths and the header's height (56, 64, 16, 12, 20, 8) are fixed; only the `theme.spacing` ones follow the theme's density, where the web scales its 56 too.
- The icon takes the summary's ink only when it is the default one or an `Icon` with no `color`; any other icon keeps its own colour, because React Native inherits none.
- A summary with several children lays them out in a row, as the web does, and there a caller's own `Text` needs `flexShrink: 1` to wrap; a lone child and bare strings wrap by themselves.
- `AccordionActions` wraps its buttons onto a new line when they do not fit; the web shrinks them.
- Bare strings are set in MUI's default `body1` numbers; a host that re-themes MUI's typography moves the web only. A bare string in the web's summary is smaller: the browser gives the `button` its own 13.33px font there.
