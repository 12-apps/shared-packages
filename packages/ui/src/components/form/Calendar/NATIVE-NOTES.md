# Calendar on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- `className` and `dayClassName` are not in the native types: React Native has no CSS classes. A `style` prop takes the container's place for a host that already has a surface; a single day's look goes through `renderDay`.
- A half-picked range shows no hover preview: touch has no pointer over a day. The band is drawn once the end is picked.
- `renderFooter` always sits below the months. The web puts it beside them when two or more months are shown.
- Month, weekday and day names come from `Intl`, with the options other ported components already use. The web lanes run them on a browser's `Intl`; Hermes' own output has not been read on a device.
- The tab stop, the arrow keys and the roles `grid`, `gridcell` and `columnheader` reach the web build of this file (React Native Web) and a hardware keyboard there. React Native core sends no key events to a view and has no `gridcell`: on a phone each day is announced by its full date, with its selected and disabled states.
- A month or year that cannot be picked is skipped by the arrow keys of the pick grids: React Native Web makes it a disabled button, which cannot take focus. The web's stop on it.
- A day is 44 tall at every width, and 44 across from a 308 wide month up (the web's month stops at 304). In less, seven columns and the calendar's own padding (24 a side) leave about 39 on a 320 screen edge to edge, 34 inside a 16 page margin. A host with a surface of its own can pass `style={{ padding: 0 }}`: 41 inside that margin. With `fullWidth` the calendar takes the room of a host that hugs it, as the web's, when that host is a column and the calendar's `style` gives it no width or place of its own (`width`, `maxWidth`, `aspectRatio`, `left`, `right` or `inset`, an `auto` side margin, `position: 'absolute'`): such a calendar stays where its host puts it. In one that is a row, a phone's layout engine (Yoga) gives the month 280, and the calendar grows as tall as a taller neighbour in it, whatever the row's `alignItems`: a known limit. Such a host passes `style={{ alignSelf: 'flex-start' }}` to keep its own height. Without `fullWidth`, Yoga gives a hugged month 308 when it is alone and 280 when it is one of two. A host's `renderDay` days wider than their column overlap.
- The month arrows are named with no `labels` too, in English; the web's default caption names them only for a host that passes `labels`.
- The dark paper is the theme's flat paper: MUI lightens an elevated dark surface with an overlay, which no ported surface draws.
- A day of the neighbouring month has the web's own contrast, 3.19:1 in light, below the 4.5:1 of AA. FUT-8042 changes both renderers.
- The month titles and names follow MUI's default type sizes. A theme that changes MUI's `h6` or `body1` changes the web only.
- iOS reads no label on a container that is not itself an accessible element: `ariaLabel` and the month's name on its grid reach Android and the web.
- Inside a React Native `Modal`, Android's Back goes to the modal. On a screen, Back closes an open month or year grid first.
- A month's name breaks only between words in a browser, as the web's does. On a phone, Yoga knows no longest word: between two arrows with less room than that word (a month under about 185 in pt-BR: two 44 arrows and "Setembro"), the platform may still break inside it. A host's own header (`renderHeader`) has no such floor in a browser either, so one cut short to a line stays between the arrows. What cannot give way, a long unbroken word, is clipped on both sides, 4 px into each arrow's spare room: a focus ring is whole there, and a shadow wider than that is cut at the sides.
- The days follow the platform's own right-to-left setting. There is no `dir` to read.
- `showWeekNumbers`, `closeOnSelect` and `fixedRange` are accepted and read by neither renderer.
