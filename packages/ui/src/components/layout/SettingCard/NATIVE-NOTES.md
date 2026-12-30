# The setting cards on React Native

Known rendering gaps, one bullet each; `pnpm native:ledger` reads them.

- A summary that is a node, or text beside a card's `titleAction`, is shown whole. Text is cut at two lines with the [i], as on the web.
- The resting track is cut to 3:1 on `background.paper` and `background.default`. The web also cuts it on `uiSurfaces.page`, a token the native theme does not have: a host that paints its page in a third colour has to check the track on it.
- On a device the switch reads the title as its name, and a text summary with the save error as its hint, so neither text is a stop of its own. A summary that is a node stays readable by itself, and only the error goes in the hint. A user who turned hints off hears neither.
- `copy.saving` sits in a live region. Android announces it; iOS has no live region, so there the switch's busy state is what says it.
- In a browser, through react-native-web, a mouse press that selects any of the row's words is a selection and does not flip the switch, as on the web. A slip of a few pixels can select a letter. Native text is not selectable on a device, so no press there is a selection.
- `headingLevel` sets the level of a `SettingCard`'s title in a browser; a device says "heading" with no level. On `SettingToggle` and `SettingGroup` it has no effect: there the title is the switch's name, not a heading.
- The spinner is `ActivityIndicator` at 16. iOS has two sizes only and draws its small one, 20.
- A group's rows dim and light with no transition.
- A group that is off disables its own rows. Another control inside it takes no touch and is hidden from a screen reader, but a browser's Tab still reaches it through react-native-web, which has no `inert`: pass that control `disabled` as well.
- A card fills its row's height only as an item of a `SettingGrid` or a `CardGrid`: its child, or one of the cards a component among its children draws. A host's own box between the two takes the height only with `flexGrow: 1`, and the card in it the same. A `Card` between the two is as tall as its content too, or as its own style says; one of several `Card`s that one component draws is as tall as its row. Either way the setting card in it fills it. Outside a grid the web's `height: 100%` is not kept.
- Type is MUI's own (`subtitle1` at 16 over 28, `body2` at 14 over 20); a host that re-themes MUI's typography moves the web only.
- A group's title and switch take a touch across 40px of height (`hitSlop`), the touch floor, and are drawn at the web's 28 and 26; the web's take a click at the height they are drawn.
- An open card's border and shadow, and the arrow of "learn more", change with no transition.
- On a device an opened card moves the screen reader to its title, not to the first control: there is no way to ask for that control. A field the form focuses itself as it mounts keeps it. A field with `autoFocus` takes the keyboard on its own, later than the card can see, so the reader is still sent to the title. In a browser the focus goes where the web puts it.
- On a device Back cancels the open card, the last one opened first, wherever the focus is. While it saves, Back does nothing and leaves the screen where it is.
- `saveErrorClearKey` drops a rejected save's line as on the web: both renderers read it through the same state hook, so nothing differs.
- In a browser Escape cancels as the key comes up; the web answers as it goes down.
- While Save waits, a device says "busy" and not "dimmed"; a browser gets `aria-disabled` as on the web.
- `SettingGrid` counts its columns from its own measured width, so in a browser a resize shows the old columns for one frame. `SETTING_GRID_CONTAINER` is web only: there is no container query to name.
- A child of `SettingGrid` that is a component drawing nothing still takes a column; leave it out instead.
- A component that draws several setting cards, switches, groups, grids or plain `Card`s as one child of `SettingGrid`, and nothing else, gets a column for each, as on the web, and an open one takes the row. With anything else among them (a text, a button, a host's own box, a card in one) all of it is stacked in one column, a gap apart, and an open card widens that column to the row; the web gives each piece a column. An open `Modal` does not count. A piece that is no card and appears by itself, with no card beside it drawn again, is as wide as its content until the grid is drawn again or changes height. Put such a piece straight in the grid, or in a fragment, and it has a column of its own. On a device this needs React Native 0.82 or later: before it, several cards of one component are always stacked in one column.
