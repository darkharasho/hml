# Release Notes

Version v1.13.0 — December 30, 2026

| Platform | File |
| --- | --- |
| **Windows** | `hml-1.13.0-setup.exe` |
| **macOS** (Apple Silicon) | `hml-1.13.0-mac-arm64.dmg` |
| **macOS** (Intel) | `hml-1.13.0-mac-x64.dmg` |
| **Linux** | `hml-1.13.0.AppImage` |

## Links and commands survive an update
Clicking a Nexus download link or running an `hml` command while HML was updating or closing could do nothing. Now HML opens and handles it.

## Safer updates and moves on Linux
- HML checks that there's room for an update before it installs one. A full disk could leave you with no HML at all.
- If you move or rename the AppImage, start it once. Nexus links and the `hml` command then point at the new place.

## Fixes
- Your saved Nexus Mods key and GitHub token stay put when your system's password storage isn't available for a while.
- Pictures and links in the READMEs of mods on the GitHub tab now work when the author wrote them relative to the repo.

NOTE: The update to 1.13.0 is still installed by your current HML, so the update protections start with the one after it.

## KarUI beta
Want to try it? Take `hml-karui-1.13.0-setup.exe` (Windows) or `hml-karui-1.13.0.AppImage` (Linux). [How to try it, and how to go back](https://github.com/darkharasho/hml#try-the-karui-beta).

It's the same HML on a new, lighter engine of my own. In my tests it uses about half the memory, and the download is much smaller.

Version v1.12.3 — December 3, 2026

## Shared Thunderstore mods update again
Importing a share code used to hold most Thunderstore mods at the version in the code, so they never offered updates. Now you get the shared versions and then they update like any other mod. Mods the sharer held at a version stay held for you too.

## Release a hold in one click
Held mods now have a Release hold button next to the Update button, so you don't have to dig into the ⋯ menu.

NOTE: Codes made with older HML versions import with nothing held. Mods already held from earlier imports stay held until you release them. Synced profiles still stay on the leader's versions.

Version v1.12.2 — November 29, 2026

## GitHub mods for custom Steam games
Mod authors can now list mods for games that aren't on Thunderstore or Nexus Mods. In `hml.json`, put the game as `steam-<appid>` (the Steam app id, like `steam-5531790`). That's the id HML gives a custom Steam game, and the mods show up on that game's GitHub tab. `hml validate` no longer warns about these labels.

Version v1.12.1 — November 26, 2026

## BepInEx is easier to find after a GitHub install
When a mod from the GitHub tab needs BepInEx from Nexus Mods and HML can't download it for you, the BepInEx row used to show up only on the Installed tab, so it was easy to miss. Now it also shows at the top of the GitHub tab. The message after installing has an Install button that opens BepInEx in HML's Nexus window, and it stays up longer so you can click it.

Version v1.12.0 — November 26, 2026

## Check one mod for updates
A mod's ⋯ menu has a Check for updates item. It asks Thunderstore, GitHub or Nexus Mods about that mod right away instead of waiting for the next check, and tells you what it found. If there's a newer version, the mod's Update button shows up straight away. It also tells you when a held or pinned mod has a newer version it's skipping.

## Shared GitHub mods keep updating
Importing a share code used to pin every GitHub mod to the release in the code, so they never updated afterwards. Now the code remembers each mod's update setting. You still get the exact releases that were shared, and then each mod follows the sharer's setting: auto mods update, notify mods show an Update button, and pinned mods stay put.

NOTE: Codes made with older HML versions import their GitHub mods as auto-updating. Sync codes are unchanged, and synced profiles stay on the leader's versions.

Version v1.11.1 — November 25, 2026

## Dependencies for pasted GitHub links
Pasting the link of a mod that's listed in the GitHub tab now also installs the mods it depends on, just like installing it from the GitHub tab. A message tells you what was installed and anything that couldn't be found. Links to repos that aren't listed still install only the mod itself.

Version v1.11.0 — November 25, 2026

## BepInEx for Nexus Mods games
Installing a mod from the GitHub source now also installs the BepInEx it needs on games like Invokyr, whose BepInEx is only on Nexus Mods. With Nexus Premium it installs with the mod. Otherwise it's added to the profile's list of Nexus mods to install, so you can download it from HML's Nexus window.

## For mod authors
- An `hml.json` dependency can be a Nexus Mods file: `nexus:domain/mod-id/file-id`, such as `nexus:invokyr/6/13`. It's skipped for profiles that already have that mod. The guide is at https://github.com/darkharasho/hml/blob/main/docs/catalog.md#dependencies.

Version v1.10.1 — November 25, 2026

## Fixes
- Mods from darkharasho in the GitHub tab install without asking whether to trust an unvetted author. Mods from other authors still ask the first time.

Version v1.10.0 — November 22, 2026

## GitHub mods in the Online tab
The Online tab has a GitHub source next to Thunderstore and Nexus Mods. It lists mods from public GitHub repos whose authors opted in, and you can search, install and update them like any other mod. Installing one also installs the Thunderstore mods it depends on. The list updates every 30 minutes.

## For mod authors
- To list your mod, add the `hml-mod` topic and an `hml.json` file to your repo, then publish a release with a .zip. The guide is at https://github.com/darkharasho/hml/blob/main/docs/catalog.md, or click How to list a mod in the GitHub tab.
- `hml validate` checks your hml.json before you push. `hml validate owner/repo` shows what the catalog found in a listed repo and why anything was skipped.
- A repo with several mods can give each one a tag prefix, so each mod gets its own releases.

## Fixes
- A repo removed from the catalog for abuse can't be installed another way either, whether by pasted URL, a share code or a synced profile. Mods you already have from it stop updating.

Version v1.9.9 — November 20, 2026

## Fixes
- A game you added from your Steam library that's also on Nexus Mods (Invokyr, for example) shows up in game search and Your games again. Since 1.9.4, having both copies hid both of them.

Version v1.9.8 — November 20, 2026

## Fixes
- Nexus files you download from their page in HML's Nexus window (mods whose author turned off Mod Manager Download) now install without a Nexus Mods API key. Mod Manager Download, Install and Update still need one.

Version v1.9.7 — November 20, 2026

## Fixes
- BepInEx installed from Nexus Mods now loads under Proton. Starting a game with BepInEx deployed sets Proton to load BepInEx's winhttp.dll from the game folder, so mods run without Steam launch options.
- A Nexus mod whose download is just a plugin DLL (and maybe a readme) now installs into BepInEx/plugins, where BepInEx loads it, instead of the game folder. Reinstall a mod like this you installed before 1.9.7 to move it.

Version v1.9.6 — November 18, 2026

## Nexus games start like any other game
Games added from Nexus Mods that HML finds through Steam (Invokyr, for example) now have Start vanilla and Start modded, like Thunderstore games. Start modded copies the profile's mods into the game folder and starts the game. Start vanilla takes HML's mods out first. HML finds the game folder through Steam, so there's nothing to set up. Deploy mods and Remove mods only appear for games HML can't start or can't find.

## Nexus mods to install, in the mod list
Nexus mods waiting to be installed now appear as dashed rows in the profile's mod list, not in a separate box. A profile whose only mods are waiting ones no longer shows the "Browse mods" page.

## Fixes
- Picking a Nexus game from the home page keeps its Steam cover on the game page.
- Profile names are unique. Importing or creating a profile with a name already in use adds " (2)", " (3)" and so on.

Version v1.9.5 — November 18, 2026

## Nexus mods to install, listed in the profile
When an imported profile has Nexus mods that a free account has to download from their pages, HML now lists them at the top of the profile's Installed tab. Click Install, or Install all, and HML's Nexus Mods window opens each file page. Click "Mod Manager Download" and HML installs the file into that profile; the mod then leaves the list. The list stays with the profile until each mod is installed, and ✕ removes one you don't want. Mods skipped because no Nexus API key was set are listed too.

The import result now offers "Install N Nexus mods" to start right away, or Later. Synced profiles you follow show their manual downloads in the same list.

Version v1.9.4 — November 18, 2026

## Play deploys your mods
For games where HML copies mods into the game folder, Play now deploys the current profile first and then starts the game. Switching profiles, or turning mods on and off, no longer needs a separate Deploy before playing. If the deploy fails, HML shows the error and doesn't start the game. Deploy mods and Remove mods are still there.

## Fixes
- Steam games added from Nexus Mods (Invokyr, for example) show their cover and get a Play button once HML finds them installed through Steam.

Version v1.9.3 — November 17, 2026

## Mods with manual downloads only
Some Nexus Mods authors turn off "Mod Manager Download", so their pages only offer the file itself. Downloading one in HML's Nexus window used to save the zip to your Downloads folder and nothing else. Now HML installs it right away, just like a mod manager download, and moves on to the next page.

## Fixes
- Downloads from HML's Nexus window install into the profile you opened them from, even if you switch to another profile before you finish. This matters most for a synced profile's manual downloads.
