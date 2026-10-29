# superdextrous

Superdextrous is a project to encourage Linux apps to support the <kbd>super</kbd> key for GUI operations, such as <kbd>super</kbd>-<kbd>c</kbd> for copy.

Apps that support <kbd>super</kbd> chords this way, or can be configured to support them, are "superdextrous".

Apple Unix variants --- macOS, Mac OS X, and even A/UX --- have a keyboarding advantage that Linux graphical environments have so far refused to copy: the command key (<kbd>cmd</kbd>), which we call <kbd>super</kbd> here. This is really too bad, because it's a key that is dedicated for GUI operations, and gives terminals and text editors full use of <kbd>ctrl</kbd> and <kbd>alt</kbd> keys.

There is no reason to remember that your terminal needs <kbd>ctrl</kbd>-<kbd>shift</kbd>-<kbd>x</kbd>/<kbd>c</kbd>/<kbd>v</kbd> for cut/copy/paste. If your environment used <kbd>super</kbd>-<kbd>x</kbd>/<kbd>c</kbd>/<kbd>v</kbd> for these functions instead, you'd have consistency everywhere.

This also would allow text fields to support Emacs keybindings even in other apps, like <kbd>ctrl</kbd>-<kbd>a</kbd>/<kbd>e</kbd> for beginning/end of line, or <kbd>alt</kbd>-<kbd>b</kbd>/<kbd>f</kbd> for backward/forward word.

## Philosophy

It's good to have consistent keybindings across all apps, including terminals and advanced text editors. It makes sense to use a different shortcut key for GUI operations compared to Unix/terminal ones.

It's worth asking app developers, commercial vendors, desktop environment projects, and so forth for first party command key support. Keyboard conventions work best as conventions followed by all parties.

Note that in some cases, the easiest way to achieve superdextrous apps is to use macOS keybindings wholesale. The goal of superdextrous is not to clone the macOS experience, though; it's to use <kbd>super</kbd> as the GUI shortcut key chord consistently.

## Application configuration

To do this, you need to configure apps individually.

You can go a long way with KDE, Ghostty, VS Code, and Firefox.

* [KDE](./kde)
* [Ghostty](./ghostty)
* Firefox: `about:config`, `ui.key.accelKey` = `91`, restart the app
* Thunderbird: Settings -> General -> Config Editor, `ui.key.accelKey` = `91`, restart the app
* Visual Studio Code: someone has already done the hard work for us with the [VSCode Default Keybindings](https://marketplace.visualstudio.com/items?itemName=jbro.vscode-default-keybindings) extension
* [Web apps](./cmdwise-web)

## Why superdextrous apps instead of a macOS key remapper

* Well, first of all, it might be useful to run both, restricting the key remapper to window classes that are not possible to remap another way.
* Native app support is more direct, and has fewer things that can go wrong like stuck key states or interference with what the window manager is doing.
* Superdextrous is about using the right key for the right job; macOS remappers are about making Linux feel like a Mac. You may not want a macOS experience, but wouldn't it be nice to steal its good ideas?
* The superdextrous label provides a handle on the concept when talking with app developers.
