# Nova

[Watch the demo video](https://github.com/niveditmohan/nova-browser/releases/latest)

**A premium and minimal, privacy-first desktop browser with a floating glass dock.** Built on Electron.

![Nova](docs/screenshots/15-private-window.png)

Most browsers stack a title bar, a tab strip, a toolbar and a bookmarks bar above your page. Nova puts everything in one floating capsule at the bottom of the window and gives the whole page the rest of the space. Tabs shrink to favicon dots, the address bar is a command bar, and privacy protection is on by default.

## Features

### Interface
- **Floating glass dock** with back, forward, reload, an address pill, tabs, a new-tab button, the privacy shield and a menu. Place it at the bottom or the top.
- **Tabs as dots.** Inactive tabs collapse to a favicon; the active tab expands to show its title. Drag to reorder, middle-click to close.
- **Command bar** (`Ctrl+L` or `Ctrl+K`). Type to search or open an address, jump to an open tab, open a shortcut, or run a command such as *New private window*, *Settings* or *Clear browsing data*.
- **New tab page** with a clock, a greeting, a search box, tilted glass shortcut tiles and the number of trackers blocked.
- **Liquid-glass styling** with live-adjustable blur, opacity, corner roundness and glow.

### Customization (Settings, `Ctrl+,`)
| Section | What you can change |
| --- | --- |
| **Appearance** | Theme (Mono, Paper, Dusk, Rose, Moss), accent color, background glow, glass opacity, blur strength, corner roundness, interface font (Grotesk, Wide, System, Mono), interface size (85 to 125%), dock position, tab titles, animations on or off. Changes apply live. |
| **New tab** | Show or hide the clock, greeting, search box and tiles; 12 or 24-hour clock; your own shortcut list. |
| **General** | Search engine (DuckDuckGo, Brave Search, Startpage, Ecosia, Google, Bing or a custom URL) and what happens at startup (new tab, last tabs or a home page). |
| **Privacy** | Every protection below can be switched on or off, plus filter-list management and a "clear data" button. |
| **Security** | DNS-over-HTTPS, saved site permissions, a button to open a private window and a browser-engine version check. |

### Privacy and security
- **Ad and tracker blocking** using a bundled list of about 87,000 known ad and tracker domains, plus a small set of rules that hide leftover empty ad boxes.
- **Third-party cookie blocking.**
- **HTTPS upgrade** for `http://` pages where possible.
- **Tracking-parameter stripping** (`utm_*`, `fbclid`, `gclid` and similar) from addresses.
- **Do Not Track and Global Privacy Control** headers on every request.
- **Cleaner browser identity.** Nova removes the `Electron` and `Nova` tokens from the user agent.
- **WebRTC IP-leak protection** and **spellcheck disabled** (so typed text is never sent to a spelling service).
- **Permissions are asked, not assumed.** Camera, microphone and notifications prompt you (once per session, or permanently if you tick "Remember for this site"). Other sensitive permissions such as location are denied; only fullscreen and safe clipboard writes are allowed. Saved choices are listed in Settings, where you can forget them.
- **DNS-over-HTTPS** with Quad9 (default), Cloudflare, Mullvad or your own provider, in Off, Automatic or Strict mode.
- **Private windows** (`Ctrl+Shift+N`) use their own in-memory session and are wiped when closed.
- **Per-site pause.** Turn blocking off for a single site from the shield popover.
- **Filter-list control.** Update the list, point to your own hosts-format list, add domains to always block, or list sites to never block.
- **Clear data on exit** and **clear now**.
- **Per-tab blocked counter** on the shield, and an all-time total on the new tab page.
- **Hardened web content.** Pages run sandboxed with context isolation and no Node.js access, navigation is limited to `http(s)` and Nova's own new-tab page, and only Nova's own windows can call its internal IPC handlers.

## Screenshots

| | |
| --- | --- |
| ![Command bar](docs/screenshots/03-command-palette.png) | ![Privacy shield](docs/screenshots/04-privacy-shield.png) |
| ![Appearance settings](docs/screenshots/06-settings-appearance.png) | ![Security settings](docs/screenshots/12-settings-security.png) |
| ![New tab](docs/screenshots/02-new-tab.png) | ![Private window](docs/screenshots/15-private-window.png) |
| ![Dock on top](docs/screenshots/13-dock-top.png) | ![Custom colors and glass](docs/screenshots/14-custom-colors-glass.png) |

All themes: ![Themes](docs/screenshots/16-themes-overview.png)

<sub>Screenshots use fictional demo websites.</sub>

## Getting started

**Requirements:** [Node.js](https://nodejs.org) 20 or newer. Windows 10 or 11 is the primary target.

```bash
git clone https://github.com/<your-username>/nova-browser.git
cd nova-browser
npm install
npm start
```

### Build a Windows app

```bash
npm run build:win
```

This creates `out/Nova-win32-x64/`. Double-click `Nova.exe` to run it, or zip the whole folder to share it.

The build script also embeds the Nova icon into `Nova.exe`. Windows pins the icon stored inside the executable, so without this step a pinned taskbar shortcut shows the default Electron icon.

The app is not code-signed, so Windows SmartScreen may show "Windows protected your PC" on first launch. Choose **More info**, then **Run anyway**.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+T` | New tab |
| `Ctrl+W` | Close tab |
| `Ctrl+Shift+T` | Reopen closed tab |
| `Ctrl+L` / `Ctrl+K` | Command bar |
| `Ctrl+,` | Settings |
| `Ctrl+Shift+N` | New private window |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous tab |
| `Ctrl+1` to `Ctrl+9` | Jump to tab (9 is the last tab) |
| `Alt+Left` / `Alt+Right` | Back / forward |
| `Ctrl+R` / `F5` | Reload |
| `Esc` | Close the open overlay |

## Limitations

Nova is a small project, not a replacement for a fully maintained browser. Please read this before relying on it.

- **No automatic updates.** Nova's engine (Chromium inside Electron) only receives security fixes when you rebuild it with a newer Electron. Settings, Security can check whether a newer Electron exists, but it cannot install it for you. Avoid using Nova for banking or other high-stakes accounts.
- **Privacy is not anonymity.** Websites and your network can still see your IP address. Use a VPN or Tor if you need that.
- **Ad blocking is domain-based.** Ads served from the same domain as the page (for example, video ads on some sites) are not removed.
- **Cookie blocking can break some logins and embeds.** Use **Pause on this site** in the shield popover if a site misbehaves.
- **Not built yet:** bookmarks, history, a downloads manager, find-in-page and extensions.
- **Platform support:** developed for Windows. It runs on Linux in testing; macOS is untested.

## Project structure

```
nova-browser/
├── main.js            # Main process: windows, protections, DNS-over-HTTPS, permissions, IPC
├── preload.js         # Safe bridge between the UI and the main process
├── renderer.js        # UI logic: tabs, command bar, privacy popover, settings
├── index.html         # Browser window markup (dock, overlays)
├── style.css          # Browser chrome styling
├── theme.css          # Themes, fonts and glass variables (shared with the new-tab page)
├── newtab.html        # New tab page
├── blocklist.txt      # Bundled ad and tracker domains
├── fonts/             # Bundled fonts and their licenses
├── scripts/
│   ├── build-win.js         # Windows build + icon embedding
│   └── update-blocklist.js  # Refresh blocklist.txt
└── docs/screenshots/
```

Settings are stored locally in `nova.json` inside Nova's user-data folder (`%APPDATA%\Nova` on Windows). Nothing is sent anywhere.

## Development notes

- **Tabs are `<webview>` elements.** Each one must carry a `partition` attribute set by the UI. Electron ignores changes made to `params.partition` inside `will-attach-webview`, so the main process only verifies that the attribute matches the window's own session and otherwise blocks the page. Without the attribute, a page would silently load in an unprotected session.
- **Updating the blocklist:** `npm run update-blocklist` (optionally pass your own hosts-format URL).
- **Updating Electron:** bump `electron` in `package.json`, run `npm install`, then rebuild.
- **`npm audit`:** the packaged app has no runtime dependencies. Advisories reported by `npm audit` concern build tooling only.

## Roadmap

- Bookmarks, history and a downloads panel
- Find in page
- Auto-update and a signed installer
- Tab groups

## Credits

- [Electron](https://www.electronjs.org/)
- Ad and tracker list derived from [StevenBlack/hosts](https://github.com/StevenBlack/hosts) (MIT)
- Fonts: [Michroma](https://github.com/googlefonts/Michroma-font), [Silkscreen](https://github.com/googlefonts/silkscreen) and [Space Grotesk](https://github.com/floriankarsten/space-grotesk), all under the SIL Open Font License 1.1

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for details.

## License

[MIT](LICENSE)
