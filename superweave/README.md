# superweave

Generate desktop web apps with Super-key editing shortcuts.
Requires Node >=22. Install the CLI into a user-owned prefix:

```sh
cd superweave
npm install
npm install --global --prefix "$HOME/.local" "$PWD"
export PATH="$HOME/.local/bin:$PATH"
```

Add the PATH export to your shell startup file to keep it across sessions.
This avoids the permission errors that `npm link` can encounter
when npm's default global prefix is system-owned.
If your default prefix is already writable, `npm link` also works.
Neither approach requires `sudo`.

Uses standard Node.js and npm, with `cross-spawn` for portable process launching.
No Python, bundler, or alternative JavaScript runtime is needed.
The installation makes the `superweave` command available on PATH.
The symlink-safe entry point also works directly as `superweave/bin/superweave`
from the repository root, without linking.

```sh
superweave https://mattermost.example.com --name mattermost.example.com \
  --output ~/Applications/mattermost.example.com --force

~/Applications/mattermost.example.com/mattermost-example-com-binary
```

- Uses `pake` on PATH, otherwise `npx pake-cli` (may download/prompt).
  `--pake` overrides this with one executable, not a shell command.
- Linux builds a user-owned executable; macOS/Windows keep native packaging.
  Build prerequisites: Node/Rust and platform libraries; Linux runtime needs GTK/WebKit.
- `--generate-only` skips compilation; `--force` replaces generated config/injection.
  Regenerate after moving the output directory; injection paths are absolute.
- `--targets rpm` / `--targets appimage` or `--bundle` enables Linux packaging.
  RPMs can inherit restrictive cached asset modes; raw executables avoid that issue.
- See `superweave --help` for icon, size, identifier, and activation options.
  Desktop launcher entries are not installed automatically.

## Shortcuts

Linux/Windows injection only; macOS keeps native editing and menus.
Command means Meta/Super; Option means Alt.

| Shortcut                      | Action                                                     |
| ----------------------------- | ---------------------------------------------------------- |
| Cmd-X/C                       | Cut/copy through WebView editing commands                  |
| Cmd-V                         | Native paste attempt, then permission-dependent plain text |
| Cmd-A                         | Select focused field/editor, otherwise the document        |
| Cmd-Z / Shift-Cmd-Z           | Undo/redo                                                  |
| Cmd-F / Cmd-G / Shift-Cmd-G   | Find / next / previous                                     |
| Cmd-R / Cmd-[ / Cmd-]         | Reload / back / forward                                    |
| Cmd-W                         | Close current window, if Tauri permits                     |
| Ctrl-A/E                      | Current line start/end                                     |
| Ctrl-B/F                      | Previous/next character                                    |
| Ctrl-K                        | Kill selection or line tail; at line end, kill newline     |
| Ctrl-Y                        | Yank last killed plain text                                |
| Option-B/F, Option-Left/Right | Previous/next word                                         |
| Option-Backspace/Delete       | Delete previous/next word, or selection                    |
| Shift + movement              | Extend selection                                           |

## Limits

- Cmd-T/N/Q, Cmd-arrow/zoom, and Option-Up/Down are not added off macOS.
- Use native Ctrl-V for images/files/rich text; clipboard permission and WebView
  editing support vary. Kill/yank uses one document-local buffer, excludes passwords,
  and has no kill ring. Textarea line movement follows newlines, not visual wrapping.
- Compositor bindings, cross-origin iframes, and custom editor models can interfere.
  Tests mock DOM/build boundaries; real desktop behavior still needs verification.
- KDE/Wayland titlebar buttons: rebuild with `--wayland-titlebar-workaround`.
  This briefly toggles maximize/restore after startup; native state/user-action races
  remain possible, and failed IPC can leave the window maximized.
  Fullscreen is skipped. Alternatively use `GDK_BACKEND=x11 /path/to/app-binary`.

## Tests

```sh
cd superweave
npm test
```
