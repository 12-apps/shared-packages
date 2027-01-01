# Edit chips on their own line (FUT-7310)

Kept work, not for merge: it waits for a prototype approved by the owner, because it changes a screen's look.
When the chrome of an existing discount is under 416 px wide, its rule chips leave the pill's row and take their own line.
With unsaved changes and a pendência, the chips' room goes from 47.6 to 326 px (form, 390) and from 79.6 to 358 px (dialog, 390).
The cost: the sticky chrome goes from 48 to 96 px there, so 48 px less is left for the form (630 to 582 px at 390x844).
The code is the parent commit, 271292dd. Each picture is 390x844, light: main on the left, this version on the right.
