# Review — Encrypted backup of Hari's data to GitHub (L-598)

- Tier: Large (new stored format, restore) · Written 2026-12-29 · Base `9d890136`

## In plain words

Once a day, at a time you pick, Hari packs its data into one compressed file, locks it with your password (encryption) and uploads it to a private GitHub repository you choose. "Back up now" does the same at once and shows when the last backup was made. Restore brings one back. No copy stays on the PC.

## What is in it

- Chats, notes, prompts, tasks and usage (`hari.db`) and Activity (`activity.db`), taken as a consistent copy while Hari runs (`VACUUM INTO`).
- Projects and settings (`settings-backup.json`), Sakhas, note images, project logos, backgrounds, wallpaper, whiteboards, and small settings files.
- Left out: account sign-ins, keys and tokens, attachments, checkpoints, logs, video tools. Resources have their own backup (Settings → Resources).

## How it works

- File: `hari-<UTC date>-<time>.haribackup`, an asset of the release `hari-backups` in the chosen repository. The newest 5 stay; older ones are deleted.
- Format: a 28-byte header (`HARIBAK1`, salt, iterations), then 1 MiB pieces sealed with AES-256-GCM. The key comes from the password (PBKDF2-HMAC-SHA256, 600,000 rounds). Each piece is tied to its place and the last one is marked, so a cut or changed file is refused. Inside: zstd over a plain list of files, `manifest.json` first.
- The password is in the Windows credential store so the daily run can use it. It is never uploaded. Lose it and the backups cannot be opened.
- Schedule: checked every minute. A time missed while the PC was off runs at the next start; a failure is tried again after an hour.
- Restore: download, unlock and check the file first; then back up today's data; then restart. The next start swaps the files before any database opens, and the window's settings are replaced before the app loads.

## Rules that must hold

- Nothing is uploaded unless GitHub says the repository is private; checked every time.
- The file is unlocked and read through once before upload, and its size on GitHub must match before it counts as a backup.
- Only files with Hari's exact backup name are ever deleted. Nothing is deleted when the new backup is less than half the size of the largest one kept, so an emptied app cannot push the good backups out.
- Restoring never starts before today's data is on GitHub.
- A restore that cannot swap the files puts the current ones back.
- The temporary files on the PC are removed after every run, and at start if a run was cut off.

## Alternatives

- OneDrive or a local folder: turned down, GitHub only and nothing kept locally.
- Committing the file to git: files over 100 MB are refused and history never shrinks. Release files allow 2 GB each.

## Not in this version

Attachments, choosing how many to keep, restoring only some of the data.

## Todos

- [x] File format, with tests
- [x] Backup, schedule and clean-up, with tests
- [x] Restore at start, with tests
- [x] Settings → Storage section, with tests
- [ ] Manual: set it up, "Back up now", the date appears and the file is on GitHub
- [ ] Manual: restore that backup; chats, projects and settings are back after the restart
