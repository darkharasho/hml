# Releasing HML

HML ships signed, auto-updating desktop builds. A push of a `v*` tag runs
`.github/workflows/release.yml`, which builds the Linux, Windows and macOS files,
puts them on a draft GitHub Release with the notes from `RELEASE_NOTES.md`, and
publishes it once the owner approves.
Installed copies of HML update themselves from that release via
`electron-updater` (`src/main/updater.ts`).

## Cutting a release

**Before a tag is pushed, the `release` environment must exist, with a required
reviewer** ([The wait for the owner](#the-wait-for-the-owner) says how to check).

1. **Bump the version** in `package.json` (no git tag yet):
   ```bash
   npm version patch --no-git-tag-version   # or minor / major
   ```
   Commit `package.json` and `package-lock.json`: step 3 takes only
   `RELEASE_NOTES.md` uncommitted.
2. **Write the release notes.** Ask Claude to write `RELEASE_NOTES.md` for the
   new version — it reads the commits/diff since the last tag and writes the
   `Version v<version> — <date>` section by hand, following
   `docs/release-notes-style.md`: the normal downloads first, the KarUI beta
   last. (No AI/network call lives in the build; the notes are authored at
   release time.)
3. **Tag + push** (this is the trigger):
   ```bash
   npm run release
   ```
   `scripts/release.mjs` verifies `RELEASE_NOTES.md` has a section for the
   current version, commits it if changed, then creates and pushes `v<version>`.
   The tag push starts the build.

`RELEASE_NOTES.md` always contains only the version currently being released —
the workflow extracts the `Version v<tag> — <date>` section for the release body
(`node scripts/releaseNotes.mjs v<version>` prints what it will use).

A pushed tag goes live once the builds finish and the owner approves. To fix a bad
release, bump the version and release again.

## The wait for the owner

The `publish` job names the environment `release`, which has the owner as its
required reviewer. Until they approve, the release is a draft that only those who
can push to the repository see.

GitHub creates a missing environment the first time a job names it, **with no
reviewer, and runs the job at once**. So the environment has to be there before the
tag. To check, with a read-only command that prints `1` or more when it is right:

```bash
gh api repos/darkharasho/hml/environments/release \
  --jq '[.protection_rules[] | select(.type == "required_reviewers") | .reviewers[]] | length'
```

`Not Found` means there is no environment, and `0` that it waits for nobody. The
`draft`, `check` and `publish` jobs ask the same (`scripts/requireReviewer.mjs`)
and fail, so nothing is published. Add the reviewer and run the failed jobs again.

To make it: Settings, Environments, New environment, `release`; tick "Required
reviewers" and add the owner. Leave "Prevent self-review" off, or whoever pushed
the tag can't approve their own release. If deployments are limited to some
branches and tags, allow the tags `v*`.

**To approve:** when `check` has passed, open the run under Actions (GitHub also
sends a mail), try the files on the draft release, then "Review deployments", tick
`release`, "Approve and deploy".

**While it waits, don't add, replace or delete files on the draft.** They were
checked before the wait, and `publish` doesn't check them again. The notes may be
edited by hand, but running `check` again (as "Re-run all jobs" does) replaces
them with those from `RELEASE_NOTES.md`.

**If the trial finds a problem**, the fix goes out under a new version:

1. **Reject the waiting run** ("Review deployments", tick `release`, "Reject").
   Until then it can be approved for up to 30 days, long after you have moved on.
2. **Delete its draft**, and keep the tag:
   `gh release delete v<version> -R darkharasho/hml`. Without a draft, `publish`
   refuses even if somebody runs it again.
3. Commit the fix on `main` and [cut a release](#cutting-a-release) with the next
   version. `npm run release` does nothing for a tag that is already on origin. The
   notes cover everything since the last *published* release.

**If you rejected by mistake**, leave the draft and use "Re-run failed jobs" on
the run: `publish` asks for approval again. That works within the 30 days.

A wait ends after 30 days: the job fails and the release stays a draft. GitHub
runs jobs again only within 30 days of the run's start, so after that, bump the
version and release again.

**To take the wait out:** in `release.yml`, remove `environment: release` from
`publish`, and the step that runs `requireReviewer.mjs` from `draft`, `check` and
`publish`; change `tests/scripts/releaseWorkflow.test.ts` to match. Removing only
the reviewer on GitHub makes the release fail at `draft`.

## Two engines, three channels

HML runs on Electron or on KarUI. Every release carries both for Linux and
Windows, on three update channels. An installed HML follows the channel its
download came from, and stays on it.

| Channel | Who is on it | Engine they get |
| --- | --- | --- |
| `latest` | everybody who downloaded HML the normal way | `defaultEngine` in `karui.json` |
| `karui` | people who downloaded the KarUI beta | `karuiChannelEngine` in `karui.json` |
| `electron` | people who went back to Electron, by hand or because KarUI couldn't start | always Electron |

macOS has one build, on Electron, and none of this affects it.

People get the beta, and leave it, as the README's "Try the KarUI beta" says. On
KarUI, Settings says "KarUI beta" after the version and has no "Download pages in
my browser".

`karui.json` is the only thing to edit. Its two settings are `electron` or
`karui`:

| Stage | `defaultEngine` | `karuiChannelEngine` |
| --- | --- | --- |
| Beta | `electron` | `karui` |
| Everybody on KarUI | `karui` | `karui` |
| Everybody back on Electron | `electron` | `electron` |

A change reaches people with the next release, as a normal update. Their
settings, mods and profiles stay: both engines use the same data folder.

### Moving everybody to KarUI

Bump the version, set `defaultEngine` to `karui`, commit, and release as above.
People on `latest` get KarUI. The beta's users keep it, and people on `electron`
keep Electron.

### Moving everybody back to Electron

No code has to be reverted.

1. **Bump the version.** Installed copies only update to a higher one.
2. **Set both** `defaultEngine` and `karuiChannelEngine` to `electron` in
   `karui.json`, and commit.
3. **Tag** with `npm run release`, after writing the notes.

People on `latest` and on `karui` both get the Electron build. People on
`electron` just get the new version. Everybody stays on their channel, so setting
an engine back to `karui` in a later release moves that channel to KarUI again.

To take back only the switch, set `defaultEngine` alone: the beta's users stay on
KarUI.

### The KarUI build

`karui.json` also pins the KarUI build that makes the packages: its `version`,
and the sha256 of its archive for each platform. The workflow downloads
`karui-<version>-linux.tar.gz` and `karui-<version>-win.tar.gz` from the KarUI
release `v<version>` and runs nothing from them unless the sha256 matches. It is
needed for every release, even with both settings on `electron`.

A sha256 of all zeros, for either platform, means that no release is pinned yet:
both build jobs then fail at "Get the KarUI build pinned in karui.json", before
they download anything, and nothing is published. How the archives are made is in
KarUI's `packages/packager/README.md`.

### Test builds

A push to the `karui` branch runs `.github/workflows/karui-test-build.yml`,
unless it changes only docs, tests or the site. It makes signed Windows packages
of every channel, checks their signatures, and runs KarUI's Windows update chain
with them in the same job. That includes the way back from KarUI: its rescue
program has to accept the signed Electron installer. A pinned KarUI that is too
old to test that fails the job. It publishes nothing: only pictures of the
runner's screen are uploaded. The signed packages stay on the runner. They are
in no artifact, which anybody signed in can download, and in no Actions cache,
which a pull request from a fork can read. So running the chain again means
signing again.

It takes KarUI from a CI run instead of a release. Two values in `karui.json` pin
it: `ciRun`, the number of the run, and `sha256.win`, the sha256 of its
`karui-archive-win`. Both are in the run's summary. Without them the workflow
builds nothing and says so. GitHub deletes a run's artifacts after 90 days; then
pin a newer run.

`publisherName` in `electron-builder.yml` is a person's name, and these logs are
public. The job hides it first (`scripts/publisherName.mjs mask`). What the build,
the signature check and the chain say goes to files, and a file that has the name
in it is not shown and fails the job. `release.yml` does the same, except on macOS:
electron-builder always says whose certificate it signs with there, so only the
lines without a name are shown.

## Required secrets / variables (GitHub repo settings)

The macOS and Windows signing secrets are **already set** on `darkharasho/hml`
(loaded from 1Password with `gh secret set`, see below). If they go missing, the
`build-mac` job fails at "Verify macOS signing identity is visible" or the
Windows build fails at "Check the Windows signing secrets are set", and the
release stays a draft (the `check` job needs every build).

| Name | Type | Purpose |
| --- | --- | --- |
| `CSC_LINK` | secret | base64 of the Developer ID Application `.p12`. |
| `CSC_KEY_PASSWORD` | secret | the `.p12` export password. |
| `APPLE_ID` | secret | Apple ID email (for notarization). |
| `APPLE_APP_SPECIFIC_PASSWORD` | secret | app-specific password (for notarization). |
| `APPLE_TEAM_ID` | secret | Apple Developer Team ID (`YMPSC6RQ4F`). |
| `AZURE_TENANT_ID` | secret | Entra tenant of the Artifact Signing account. |
| `AZURE_CLIENT_ID` | secret | app registration `github-actions-code-signing`. |
| `AZURE_CLIENT_SECRET` | secret | that app's client secret (expires 2028-11-05). |

`GITHUB_TOKEN` is provided automatically. Release notes are written by hand, so
no AI API key is needed.

## macOS signing

The `build-mac` job imports the cert into a temporary keychain and hands
electron-builder `CSC_KEYCHAIN`, then notarizes with the `APPLE_*` values
(`mac.notarize: true` in `electron-builder.yml`). It is the Developer ID
Application certificate of the team `YMPSC6RQ4F`, pulled from the 1Password item
`Private/Apple App Specific Password` — the same one AxiRoster uses.

### Loading the secrets from 1Password

```bash
ITEM="op://Private/Apple App Specific Password"
op read "$ITEM/bt4xtlotikkrchkzwd6wdqkru4" | gh secret set CSC_LINK -R darkharasho/hml              # Cert Base64 (SAI section)
op read "$ITEM/etntefqzgenf3zb2egcwgqpetu" | gh secret set CSC_KEY_PASSWORD -R darkharasho/hml      # Cert Password (SAI section)
op read "$ITEM/username"                    | gh secret set APPLE_ID -R darkharasho/hml
op read "$ITEM/password"                    | gh secret set APPLE_APP_SPECIFIC_PASSWORD -R darkharasho/hml
op read "$ITEM/juapwaxqpqluusuqhjaax6im2i"  | gh secret set APPLE_TEAM_ID -R darkharasho/hml
```

> The same item also has a `Cert2 (TAI)` section — a second, equally valid
> Developer ID Application cert for the same team. Either works; we use the SAI one.
> To ship unsigned mac builds, set `mac.notarize` to `false` and drop the
> signing steps — but auto-update won't work on macOS for unsigned apps.

## Windows signing

Every Windows installer, the `hml.exe` in it and KarUI's `hml-rescue.exe` are
signed with **Azure Artifact Signing** (`win.azureSignOptions` in
`electron-builder.yml`): account `darkharasho-signing` (East US), certificate
profile `public-trust`.
The `TrustedSigning` PowerShell module, installed on the runner during the build,
signs them, authenticating as the `github-actions-code-signing` app registration
(it has the "Artifact Signing Certificate Profile Signer" role on the account).
After the build, `scripts/verifySignatures.mjs` unpacks each installer, prints
the name and signature status of each of these files, and fails the job unless
every one is `Valid` and every channel has its one installer with the engine
`karui.json` gives it.

The client secret is in 1Password (`Private/Azure Artifact Signing –
github-actions-code-signing`). To set all three secrets on a repo without
printing them:

```bash
~/.claude/templates/windows-signing/set-azure-signing-secrets.sh hml
```

When the secret expires, make a new one on the app registration, update the
1Password item, and rerun the script for every repo that signs.

## What the workflow does

- **test** — `npm ci`, typecheck, lint, unit tests.
- **draft** — checks that publishing will wait for the owner, then creates a
  **draft** GitHub release for the tag. Nobody sees it, and
  no installed HML updates to it, until the last job publishes it.
- **build** (Linux and Windows) — gets the pinned KarUI build, then makes one
  package per channel with KarUI's packager and HML's own `electron-builder.yml`.
  Windows signs them and checks the signatures. All files go to the draft.
- **build-mac** (dmg + zip, x64 and arm64) — `npm run build`, then
  `electron-builder --mac --publish always`, which signs, notarizes and uploads
  to the draft.
- **check** — downloads the files from the draft and checks that all seven update
  files are there and that every file they name has the size and SHA-512 they give
  (`scripts/checkUpdateFiles.mjs`). Then it sets the release body from
  `RELEASE_NOTES.md`.
- **publish** — waits for [the owner's approval](#the-wait-for-the-owner), checks
  that the release is still a draft, and flips it out of draft.

Every action is pinned by commit, with its version beside it. To move to a newer
one, look up the tag's commit with `gh api repos/<owner>/<action>/commits/<tag> --jq .sha`.

If a job fails before the release is public, it stays a draft and nobody gets it.
Failed jobs can be run again; they replace what they uploaded to the draft.

Once the release is public, its files stay as they are. The jobs that change it
check that first (`scripts/draftRelease.mjs`), so running them again, or
force-pushing the tag, fails. On its own, the mac job builds again but uploads
nothing.

**Never delete or move the tag of a public release.** Without its tag, GitHub may
turn the release back into a draft. The check would then pass, and a new push of
the tag could replace files that people already have. To change anything, bump the
version and release again.

## Release files

| File | Platform |
| --- | --- |
| `hml-<version>.AppImage` | Linux, `latest` channel |
| `hml-<version>-setup.exe` (+ `.blockmap`) | Windows installer, `latest` channel |
| `hml-karui-<version>.AppImage`, `hml-karui-<version>-setup.exe` (+ `.blockmap`) | the same for the `karui` channel |
| `hml-electron-<version>.AppImage`, `hml-electron-<version>-setup.exe` (+ `.blockmap`) | the same for the `electron` channel |
| `hml-<version>-mac-x64.dmg`, `hml-<version>-mac-arm64.dmg` | macOS installers |
| `hml-<version>-mac-x64.zip`, `hml-<version>-mac-arm64.zip` | macOS, used by auto-update |
| `latest.yml`, `latest-linux.yml`, `latest-mac.yml` | update feeds of the `latest` channel, read by `electron-updater` |
| `karui.yml`, `karui-linux.yml` | update feeds of the `karui` channel |
| `electron.yml`, `electron-linux.yml` | update feeds of the `electron` channel, also read by KarUI's rescue program |

A Linux file's blockmap is inside the AppImage. An AppImage is the only Linux
build HML can update.

`resources/ecosystem-snapshot.json` is committed and shipped as an extra
resource, so the build generates nothing beforehand.

## Auto-update in the app

Installed builds check on launch and every 6 hours, download in the background,
and install on quit — or right away from the titlebar's "Restart to update"
pill. Settings shows the version and a "Check for updates" button. Dev builds
(`npm run dev`) and Linux builds run outside an AppImage never check.
