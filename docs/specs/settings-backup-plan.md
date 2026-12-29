# Review — Settings survive a wiped browser storage (L-591)

- Tier: Large (new stored file) · Written 2026-12-29 · Base `e87bcf88`

## In plain words

The project list and nearly every setting lived only in the window's browser storage (localStorage). On 29 Dec 2026 that storage was recreated empty, shortly after drive C ran out of space, and everything looked gone while the chats were safe in the database. Hari now also keeps those settings in an ordinary file and puts them back when the storage is empty. The daily config backup picks the file up.

## How it works

- File: `settings-backup.json` in the app data folder, `{ version, savedAt, entries }`. A day-old copy is kept as `settings-backup.previous.json` and used when the main file cannot be read.
- Save: 15 seconds after start, then every minute and when the window is hidden, only if something changed. Written to a temporary file, flushed, then renamed, so a full disk cannot damage the last good copy.
- Restore: `src/boot.ts` runs before any module that reads settings. If the marker `monocode.settingsBackup.v1` is missing (storage wiped, new PC, or first start of this version), missing settings come back from the file. A setting that already exists wins. Project lists and per-project names, colours and logos are combined.

## Rules that must hold

- Nothing is saved until the restore finished. If the file exists but cannot be read, saving stays off for that run, so an empty storage never replaces a good copy.
- Never in the file: MCP servers, anything whose name or value looks like a token, key or password.
- Also left out, being private or short-lived: drafts, prompt history, open and recent browser pages, notification and inbox read marks, locks.

## Alternatives

A database table was considered. A file won: no schema change, and chezmoi can back it up as it is.

## Not in this version

The quick composer, share bar and floating Mono windows do not wait for the restore; they pick the settings up when next opened.

## Todos

- [x] Rust load and save, with tests
- [x] Boot restore and saver, with tests
- [x] `sync-configs.ps1` and `just backup-config` include the file
- [ ] Manual: install, start: projects, theme, wallpaper and accounts are back
- [ ] Manual: change a setting, wait a minute, `settings-backup.json` has a new time
