# Superdextrous Mozilla Firefox & Thunderbird

Firefox and Thunderbird both have a configuration editor, but you get to them differently:

* Firefox: `about:config`
* Thunderbird: Settings -> General -> Config Editor

Firefox also has `about:shortcuts` which provides more extensive customization, but it is unfortunately missing a lot of commands like opening settings (so you cannot set cmd-,) and navigating tabs (so you cannot set cmd-shift-[/]).

## Set the primary shortcut key

In the config editor, set `ui.key.accelKey` = `91`.

Requires an app restart.

## Use alt/option key in text fields

In the config editor:

- `ui.key.menuAccessKeyFocuses` = `false` --- prevents pressing Alt alone from activating the menu bar.
- `ui.key.menuAccessKey` =  `0` --- disables Alt-based menu shortcuts entirely, including Alt+F for the File menu, to allow their use in text fields and website JavaScript

macOS comes with these settings.

These settings do not, unfortunately, provide Emacs keybindings (like alt-f for forward-word) in Firefox text fields.
