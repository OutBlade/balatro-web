<div align="center">

# Balatro GBA - Browser Edition

**Play the Balatro GBA fan demake instantly in your browser. No download, no install, no setup.**

[![Play Now](https://img.shields.io/badge/PLAY%20NOW-outblade.github.io%2Fbalatro--web-e8a838?style=for-the-badge&labelColor=0d0d1a)](https://outblade.github.io/balatro-web/)

[![GitHub Pages](https://img.shields.io/github/deployments/OutBlade/balatro-web/github-pages?label=GitHub%20Pages&style=flat-square)](https://outblade.github.io/balatro-web/)
[![ROM Source](https://img.shields.io/badge/ROM-GBALATRO%2Fbalatro--gba-blue?style=flat-square)](https://github.com/GBALATRO/balatro-gba)
[![Emulator](https://img.shields.io/badge/Emulator-EmulatorJS-orange?style=flat-square)](https://github.com/EmulatorJS/EmulatorJS)
[![Stars](https://img.shields.io/github/stars/OutBlade/balatro-web?style=flat-square)](https://github.com/OutBlade/balatro-web/stargazers)

[![Preview](https://outblade.github.io/balatro-web/social.png)](https://outblade.github.io/balatro-web/)

*Click the image to play*

**New: [DOOM Ghost](https://github.com/OutBlade/doom-ghost)**, race an AI through DOOM's first level in your browser. [Play it here](https://outblade.github.io/doom-ghost/)

</div>

---

## Why this exists

Balatro is the poker roguelike everyone is hooked on. The community built an impressive Game Boy Advance demake - but playing it normally means downloading a ROM and setting up an emulator. This project removes all of that friction: one link, and you are drawing cards three seconds later. On your PC, your phone, or that locked-down work laptop.

**[outblade.github.io/balatro-web](https://outblade.github.io/balatro-web/)**

- **Zero setup** - runs entirely in the browser via WebAssembly
- **Works everywhere** - PC, Mac, Chromebook, Android, iOS
- **Runs are saved for you** - close the tab and continue later in the same browser
- **Fullscreen with the whole game visible** - preserves the GBA's 3:2 picture without cropping
- **Touch controls on mobile** - with named Play and Discard buttons

---

## Updated to GBALATRO v0.2.3

The browser edition runs the [v0.2.3 hotfix](https://github.com/GBALATRO/balatro-gba/releases/tag/v0.2.3) (October 10, 2026). It fixes the game getting stuck on start-up on some platforms because of SRAM writes, on top of everything in [v0.2.2](https://github.com/GBALATRO/balatro-gba/releases/tag/v0.2.2): shop joker descriptions, high-contrast and large-font cards, saved audio and readability settings, the completed main theme, better seeded runs and an expanded game-over screen.

What changed in the browser wrapper:

- **Works on locked-down Chromebooks and networks.** EmulatorJS is now served from this site instead of a CDN, so a filter that blocks `cdn.emulatorjs.org` no longer leaves a black screen.
- **No more silent black screen.** If the game cannot start, the page says why and checks WebAssembly, WebGL and the emulator files for you.
- **Keys work right away.** Before, key presses were dropped until you clicked into the game, and again after clicking the fullscreen button.
- **Second key layout.** Classic emulator keys (`X` `Z` `A` `S`) work next to the Steam-like layout.
- **Controls card.** Press `H` or the **? Controls** button in game. It opens once on your first visit.

This is still a limited fan demake with 52 jokers. Native run loading and boss-blind effects are not complete in this release.

---

## Controls

**Mouse and touch:** click or tap what you want to use: cards, buttons, blinds, sliders and the seed keyboard. The first click on a joker picks it, a second click buys or sells it. In the shop, press and hold a joker to read its description. To move cards or jokers, use the keys or the on-screen buttons. Clicking works with v0.2.2 and v0.2.3, not with v1.1.

| Key | Also | GBA Button | Action |
|-----|------|-----------|--------|
| `Arrow keys` | | D-Pad | Navigate menus / move cursor |
| `Enter` | `A` | L | Play hand; confirm in menus, shop and blind select; **sell** on the joker row |
| `Space` | `X` | A | Select a card, confirm |
| `Escape` | `Z` | B | Deselect cards; hold over a shop joker to read its description |
| `Backspace` | `S` | R | Discard |
| `F` or `F11` | | - | Toggle fullscreen |
| `H` | | - | Show the controls card |

**Change a key:** press `H`, click the key, press the new one. If the new key already has a job, the two swap places. **Reset keys** restores the table above. Gamepads work without setup and can be remapped in the emulator's **Control Settings**.

### Selling and moving jokers

Some actions depend on where your cursor is:

- **Sell a joker** - press `Up` to move the cursor onto the joker row (in the shop or during a round), highlight the joker, then press `Enter` (GBA L). With the mouse or a finger, click it twice.
- **Move / swap jokers or cards** - highlight one, **hold** `Space` (GBA A), then use the arrow keys.
- **Read a joker description** - highlight a joker in the shop and hold `Escape` (GBA B), or press and hold it with the mouse or a finger.

Use the emulator toolbar's **Pause** button to pause.

### Saving and continuing a run

Your run is saved automatically in this browser while you play. When you come back, days or weeks later, the game continues exactly where you stopped, in the version you played. To begin a new run instead, press **Start over** in the controls card (`H`). The save is removed when a run ends.

The save stays on this device. Clearing browser data deletes it, and private windows may not keep it. **On iPhone and iPad, add the page to your Home Screen and play from there**: Safari deletes the data of sites you have not visited for 7 days.

For a backup, or to move a run to another device, use **Save State** in the emulator toolbar (the ☰ menu on phones). It downloads a file that **Load State** opens again. **Export Save File** is something else: it only holds the game's options.

Automatic saving works with v0.2.2 and v0.2.3, not with v1.1.

Save states are tied to the ROM version. Older versions stay available for old states: [v0.2.2](https://outblade.github.io/balatro-web/?version=0.2.2) and [v1.1](https://outblade.github.io/balatro-web/?version=1.1). Each version keeps its own filename and browser save namespace; updates do not migrate or delete previous saves.

---

## Android APK

The existing Android APK is a separate legacy download. It has **not** been rebuilt for this browser update; use the browser link above for v0.2.3.

[![Download APK](https://img.shields.io/badge/Download-Balatro.apk-e8a838?style=for-the-badge&labelColor=0d0d1a)](https://github.com/OutBlade/balatro-web/raw/main/Balatro.apk)

> Install tip: enable *"Install from unknown sources"* in your Android settings before installing.

---

## Tech stack

| Component | Details |
|-----------|---------|
| ROM | [balatro-gba v0.2.3](https://github.com/GBALATRO/balatro-gba/releases/tag/v0.2.3) by GBALATRO and contributors |
| Emulator | [EmulatorJS 4.2.3](https://github.com/EmulatorJS/EmulatorJS/tree/v4.2.3) (mGBA core), self-hosted in [`emulatorjs/`](emulatorjs) under GPL-3.0 |
| Hosting | GitHub Pages: one `index.html`, the ROMs and the emulator files |

The bundled `balatro-gba-0.2.3.gba` is the unmodified upstream release asset (5,076,164 bytes). Its SHA-256 matches the digest GitHub publishes for the release:

```text
037d76e6e0bb37e9f0328c8a53a802b3f5317fe7d0aa11739785e324ade1a1c4
```

---

## Usage statistics

To find out which menus are confusing, the page counts clicks, button presses and the time spent on each screen ([`usage.js`](usage.js)). It sets no cookies, stores no visitor ID, and keeps no IP addresses or typed text; every page load is a new anonymous visit. Records are deleted after 180 days. You can turn it off in the controls card (`H`), and browsers that send Do Not Track or Global Privacy Control are never counted.

The collector and its dashboard are in [`analytics/`](analytics): a Cloudflare Worker with a D1 database.

```sh
cd analytics
npx wrangler d1 create balatro-usage                                      # put the ID in wrangler.toml
npx wrangler d1 execute balatro-usage --remote --file schema.sql
npx wrangler deploy                                                       # put the URL + /e in index.html, data-endpoint
npx wrangler secret put STATS_KEY                                         # password for the dashboard
```

---

## Found a bug? Have an idea?

[Open an issue](https://github.com/OutBlade/balatro-web/issues) - gameplay bugs in the demake itself belong upstream at [GBALATRO/balatro-gba](https://github.com/GBALATRO/balatro-gba/issues), while anything about the browser wrapper (controls, scaling, saving, mobile) belongs here.

If this saved you an emulator setup, a star helps other people find it.

---

## Legal

This is a **non-profit fan project**. It is not affiliated with, endorsed by, or sponsored by Playstack or LocalThunk.

The original **Balatro** is a paid game - please support the developer:

[![Buy Balatro on Steam](https://img.shields.io/badge/Buy%20on-Steam-1b2838?style=flat-square&logo=steam)](https://store.steampowered.com/app/2379780/Balatro/)

The GBA demake ROM is sourced from [GBALATRO/balatro-gba](https://github.com/GBALATRO/balatro-gba). See the upstream project's disclaimer and contribution scope. Rights to the original game remain with their respective holders.
