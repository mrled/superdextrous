# Superdextrous VSCode

Someone has already done most of the hard work for us with the [VSCode Default Keybindings](https://marketplace.visualstudio.com/items?itemName=jbro.vscode-default-keybindings) extension. Install that extension, disable OS default keybindings, and enable macOS keybindings.

However, the VSCode terminal requires some extra work. Open the command palette and set:

```json
{
  "terminal.integrated.sendKeybindingsToShell": true,
  "terminal.integrated.allowChords": false
}
```

In VSCode parlance, a "chord" is a keyboard shortcut where the keys have to be pressed in sequence, instead of all at once. Disabling chords in the terminal allows the use of <kbd>ctrl</kbd>-<kbd>k</kbd> to kill the line, but it also prevents <kbd>super</kbd>-<kbd>k</kbd> from starting a chord. Unfortunately, the extension above doesn't affect <kbd>ctrl</kbd>-<kbd>k</kbd> chords.

You could alternatively remove all <kbd>ctrl</kbd>-<kbd>k</kbd> chords from keyboard shortcuts yourself, but sometimes extensions add these, so it's a little fragile.
