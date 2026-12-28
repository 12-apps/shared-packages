# MapPreview on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- One finger drags the marker and TWO pan the ground, where the web pans with Shift held: a touch screen has no Shift. A slide of 8 px or less is still a tap, and a slide is never also a tap, as a click is on the web. There is no pinch: the web zooms by its buttons alone, and so does this.
- An `interactive` map keeps the finger that touches it, so the page is scrolled from beside it. A map that is not interactive, the default, gives every slide back to the page.
- Fullscreen is a `Modal`, not the Fullscreen API: the same button closes it, with the exit glyph and `aria-expanded`, and so do Android's Back and the browser's Escape. The focus goes to that button on the way in and on the way out. The map in the page keeps its place, empty, while the other is open.
- `height` is dp, `rem`, `em`, `vh` or a percentage of the parent's own height. Any other CSS length (`calc()`, `dvh`) is one React Native cannot read, and falls back to the default 400.
- A press is 44 px where the web's button is 32: the face stays 32, at the web's places, and the space around it answers too. On a map too short for five of them the controls go on in a second column, and the scale and the coordinates end before the column that comes down beside them. The web keeps one column. At the normal spacing, on a map under 208 px, the column, the scale and the coordinates stand 8 px from the edges with 4 px between two of them, and the column is whole down to 192 and clipped below that. On a map under 200 px with everything on, the pieces can still lie over each other, and every control still answers.
- The search field stands between the compass and the controls, and the scale goes above the coordinates where the two do not fit side by side, as on the web. The field's edge is the native `Input`'s own, darker than the hairline the web map gives it.
- Markers stand with the pin's foot on the point, bouncing or not, and under the controls; the web puts the corner of a listed or a bouncing pin on the point and draws it over them. A marker on the other side of the 180 meridian is drawn on its near side, and a drag stops at the poles.
- The markers are beside the image in the accessibility tree, not inside it, because a reader does not enter an image. A marker with `onClick` is a button; one without is an image with its title and description, or its coordinates when it has neither. There is no Tooltip: its words are the marker's name.
- The map type button also says which type is on. The web names it only through `copy.mapTypeTitle`, a hover title, which has no touch equivalent.
- The coordinates and the scale are hidden from readers: the map's own name already says the place and the zoom.
- VoiceOver has no live region, so a new place is announced once the finger is off the map. Android and the browser read `aria-live`, off during the drag.
- No backdrop blur and no drop shadow under the pins: React Native has no `backdrop-filter`, and its `filter` draws a drop shadow on Android only. The glass variant is the same translucent paper with no blur behind it.
- The grounds' diagonal runs corner to corner. CSS's 135deg keeps its angle on a box that is not square, so the shades sit a little differently across a wide map.
- The bounce and the marching route stop under Reduce Motion as well as with `animated={false}`; on the web `animated={false}` stops the host's markers only. The pan has no 0.1 s easing: the ground is under the finger.
- A host's `uiInk` override of the map's terrain and satellite colours reaches the web only: the native theme carries no ink map.
- `googleMapsApiKey` and a marker's `icon` are accepted and draw nothing, as on the web.
- The colours are the web's, contrast included.
