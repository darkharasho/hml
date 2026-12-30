<div align="center">

<img src="build/icon.svg" alt="HML" width="128" height="128" />

# HML

**Haro's Mod Loader: a desktop mod manager for Thunderstore, Nexus Mods and GitHub.**

Pick a game, keep separate mod profiles, and start it modded or vanilla with one click.

[![Latest release](https://img.shields.io/github/v/release/darkharasho/hml?style=flat-square&color=f97316)](https://github.com/darkharasho/hml/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/darkharasho/hml/total?style=flat-square&color=0ea5e9)](https://github.com/darkharasho/hml/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/darkharasho/hml/release.yml?style=flat-square&label=build)](https://github.com/darkharasho/hml/actions/workflows/release.yml)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-6b7280?style=flat-square)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)

[**Download**](#download) · [**Features**](#features) · [**Getting started**](#getting-started) · [**Linux and Proton**](#linux-and-proton) · [**Development**](#development)

<br />

<img src="docs/screenshots/profile.png" alt="HML showing a Lethal Company profile with its installed mods" width="860" />

</div>

---

HML works like [r2modman](https://github.com/ebkr/r2modmanPlus), with a modern interface and two extra sources. Besides Thunderstore, it browses and installs mods from **Nexus Mods**. Paste a **GitHub repo URL** and HML installs the mod from the repo's latest release, then keeps it updated as new releases come out.

## Features

<table>
<tr>
<td width="50%" valign="top">

### 🎮 Games and profiles
- Every Thunderstore game, plus Nexus Mods games and any game folder you add yourself
- Finds your installed Steam games and their covers
- Separate profiles per game, each with its own mods and configs
- Drop a mod `.zip` onto the list to install it by hand
- **Start modded** or **Start vanilla** from the launch bar

</td>
<td width="50%" valign="top">

### 📦 Thunderstore
- Search, sort and filter a game's whole catalog
- Installs dependencies for you
- Shows each mod's README, changelog and dependencies
- Update one mod or all of them at once

</td>
</tr>
<tr>
<td valign="top">

### 🧩 Nexus Mods
- Browse and search Nexus mods for a game, inside HML
- Premium accounts download directly
- Free accounts use the site's **Mod Manager Download** button, and HML picks it up
- Your API key is kept in your system's secure storage

</td>
<td valign="top">

### 🐙 GitHub releases
- Paste a repo URL to install its latest release zip
- Opt in to prereleases per mod
- Updates arrive automatically when the repo publishes a new release
- Also used to install and switch BepInEx builds for your own games
- Authors can list a mod in the Online tab: see the [catalog guide](docs/catalog.md)

</td>
</tr>
<tr>
<td valign="top">

### 🔗 Share codes
- Export a profile as a short code or a `.hml` file
- Importing rebuilds the same mod list at the same versions
- Covers Thunderstore, Nexus and GitHub mods
- Imports r2modman codes and `.r2z` files too

</td>
<td valign="top">

### ⚙️ Takes care of itself
- HML updates itself from GitHub releases
- Detects a game folder's engine, exe and loader
- Backs up a hand-installed BepInEx before replacing it
- On Linux, sets up Proton for you (see [below](#linux-and-proton))

</td>
</tr>
</table>

<p align="center">
  <img src="docs/screenshots/browse.png" alt="Browsing Thunderstore mods for Lethal Company in HML" width="860" />
</p>

## Download

Get the latest build from the [**Releases page**](https://github.com/darkharasho/hml/releases/latest).

| Platform | File |
| --- | --- |
| **Windows** | `hml-<version>-setup.exe` |
| **macOS** (Apple Silicon) | `hml-<version>-mac-arm64.dmg` |
| **macOS** (Intel) | `hml-<version>-mac-x64.dmg` |
| **Linux** | `hml-<version>.AppImage` |

After it's installed, HML updates itself. On Linux, the AppImage is the only format that can update itself.

> [!TIP]
> On Linux, make the AppImage executable first: `chmod +x hml-*.AppImage`.

## Try the KarUI beta

HML runs on Electron. The beta is the same HML on KarUI, a new runtime made to take Electron's
place. It's for Windows and Linux, and you can go back at any time. Your settings, mods and profiles
stay, both ways.

One thing differs in the beta: Nexus download pages open in your browser, so with a free Nexus
account, click **Use HML for Nexus downloads** in Settings.

Get one of these from the [**Releases page**](https://github.com/darkharasho/hml/releases/latest):

| | Windows | Linux |
| --- | --- | --- |
| **KarUI beta** | `hml-karui-<version>-setup.exe` | `hml-karui-<version>.AppImage` |
| **Back to Electron** | `hml-electron-<version>-setup.exe` | `hml-electron-<version>.AppImage` |

**Windows, either way:** close HML, then run the setup file. It installs over the HML you have.

**Linux, to the beta:**

1. Close HML.
2. Download `hml-karui-<version>.AppImage`.
3. Make it executable. In your file manager, right-click the file, open **Properties** and allow it
   to run as a program (the wording differs between desktops). Or run this in a terminal, in the
   file's folder: `chmod +x hml-karui-<version>.AppImage`
4. Delete your old HML AppImage.
5. Start the new one.

**Linux, back to Electron:**

1. Close HML.
2. Download `hml-electron-<version>.AppImage`.
3. Make it executable. In your file manager, right-click the file, open **Properties** and allow it
   to run as a program (the wording differs between desktops). Or run this in a terminal, in the
   file's folder: `chmod +x hml-electron-<version>.AppImage`
4. Delete the KarUI AppImage.
5. Start the new one.

If you use the `hml` command or Nexus download links, HML points them at the new file when you start
it with the old file gone. So delete the old one first. If you started the new one first, close HML,
delete the old file and start HML again. Don't keep two copies side by side; that isn't supported.

In the beta, **Settings** says **KarUI beta** after the version. Found a problem? Open an
[issue](https://github.com/darkharasho/hml/issues) or tell darkharasho directly, and say which system
you're on and the version Settings shows.

## Getting started

1. **Pick a game.** Choose it from the grid, or add any game with **Add a game by folder…**.
2. **Choose a profile.** Each game starts with a default profile. Add more from the sidebar to keep different mod setups apart.
3. **Add mods.** Browse Thunderstore or Nexus Mods, click **Add from GitHub** and paste a repo URL, or drop a mod `.zip` onto the mod list.
4. **Start modded.** HML installs the game's loader and copies the profile's mods into place before the game starts.

To use Nexus Mods, open **Settings** and paste your [personal API key](https://www.nexusmods.com/users/myaccount?tab=api).

## Command line (for mod authors and AI agents)

Install the `hml` command from **Settings → Command line**. It lets you, or an AI agent writing a
mod, put a build into a profile the same way HML installs any mod, instead of copying files into
the game by hand:

```sh
hml games                                  # game ids, e.g. repo
hml new-profile repo "Dev"                 # a clean profile to test in
hml install repo ./build/MyMod --profile dev   # a folder or .zip with a manifest.json
hml mods repo --profile dev --json
hml launch repo --profile dev
hml uninstall repo MyMod --profile dev
```

Installing the same mod again replaces the previous build. If HML is open, commands run inside it
and its window refreshes; otherwise they run without a window. `hml help` lists everything. Without
the installed command, run HML's own executable with `--cli` in front of the command (for example
`HML.AppImage --cli help`).

To get an agent to use it, click **Copy agent instructions** in the same section and paste the
text into the agent's `CLAUDE.md` or `AGENTS.md`.

## Linux and Proton

On Linux, Windows games run through Proton. **Start modded** sets up the game's Proton prefix so BepInEx loads. You don't need to set Steam launch options or close Steam. HML keeps a backup of the prefix file it changes (`user.reg.hml-backup`).

> [!NOTE]
> Proton creates a game's prefix the first time the game runs. If you've never started a game, start it once (vanilla is fine) before starting it modded.

## Development

HML is built with Electron, React, TypeScript, Vite and Tailwind CSS.

```bash
npm install
npm run dev        # start the app with hot reload
npm test           # unit tests (vitest, 2 workers)
npm run lint       # eslint
npm run typecheck  # tsc for main and renderer
npm run build      # typecheck and build
```

To package an installer for your own platform, use `npm run build:linux`, `build:win` or `build:mac`.

<details>
<summary><b>Project layout</b></summary>

```
src/
  main/        Electron main process
    catalog/     game catalog and Thunderstore ecosystem data
    thunderstore/, nexus/, github/   mod sources
    profiles/, install/, deploy/     profiles, installs, copying mods into the game
    launch/, steam/                  launching, Steam and Proton
    custom/                          games you add yourself
    share/                           profile export and import
  preload/     the IPC bridge to the renderer
  renderer/    React UI
worker/        Cloudflare Worker that stores share codes
tests/         vitest suites
```

</details>

Releases are cut from tags. See [docs/RELEASING.md](docs/RELEASING.md).

---

<div align="center">
<sub>Made by <a href="https://github.com/darkharasho">darkharasho</a>. <a href="LICENSE">MIT licensed</a>. Not affiliated with Thunderstore, Nexus Mods or Valve.</sub>
</div>
