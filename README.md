# Hide Discord UI

Chromium extension (built for Vivaldi web panels, works in any Chromium browser) that hides parts of Discord's UI via a small in-page menu.

![icon](icon-128.png)

## What it does

A small `UI` pill appears in the top-right of Discord. Click it for toggles:

- **Top bar** — server name header (Inbox, Help, Quick Switcher)
- **Server bar** — left sidebar with guild icons
- **Channels** — channel list panel
- **Search** — channel header (channel name, search, members)
- **Message bar** — message composer
- **Compact message bar** — shrinks the composer to ~65% and drops the attach / gift / emoji / apps buttons
- **Unread banner** — "N new messages since…" bar

Toggle state is **per-channel** — each Discord channel keeps its own settings, persisted locally. Switching channels reloads that channel's state automatically.

## Install (unpacked)

1. Clone or download this repo
2. Open `vivaldi://extensions` (or `chrome://extensions`)
3. Enable **Developer mode** (top right)
4. **Load unpacked** → select this folder

## How it works

Content script runs at `document_start`, walks the DOM (and observes mutations) to tag matching elements with `data-hd-*` attributes. CSS + inline `display: none !important` hides them. URL changes trigger a state reload for the new channel.

Selectors use attribute substring matching (`[class*="guilds_"]`) to survive Discord's class-hash rotations. The top-bar matcher is structural (looks for a `bar_` element with `leading_` + `trailing_` children) so it doesn't depend on stable hashes.

## Credit

Inspired by [patrickxchong/hide-discord-sidebar](https://github.com/patrickxchong/hide-discord-sidebar).

## License

MIT
