//! Fork (Hari, L-598): Hari's data as one encrypted file in a private GitHub
//! repository, once a day and on demand, with restore. See
//! `docs/specs/github-backup-plan.md`.

mod archive;
mod swap;

use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

const CONFIG: &str = "cloud-backup.json";
const WORK: &str = "cloud-backup-work";
const EVENT: &str = "cloud-backup-changed";
const KEYCHAIN_SERVICE: &str = "com.nakulsrivastava.hari.backup";
const TAG: &str = "hari-backups";
const KEEP: usize = 5;
const FORMAT: u32 = 1;
const MANIFEST: &str = "manifest.json";
const MIN_PASSWORD: usize = 10;
const SPARE: u64 = 200 * 1024 * 1024;
const RETRY_MS: i64 = 60 * 60 * 1000;

#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Config {
    repo: String,
    time: String,
    enabled: bool,
    /// Moments before this don't count as missed.
    scheduled_from: i64,
    last_attempt: Option<i64>,
    last_backup: Option<i64>,
    last_bytes: Option<u64>,
    last_error: Option<String>,
    notice: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    repo: String,
    time: String,
    enabled: bool,
    has_password: bool,
    last_backup: Option<i64>,
    last_bytes: Option<u64>,
    last_error: Option<String>,
    notice: Option<String>,
    /// What is being done right now, in words.
    step: Option<&'static str>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Asset {
    name: String,
    size: u64,
    #[serde(default, skip_serializing)]
    state: String,
    #[serde(alias = "created_at", rename(serialize = "createdAt"))]
    created_at: String,
}

#[derive(Serialize, Deserialize)]
struct Manifest {
    format: u32,
    version: String,
    created: i64,
    bytes: u64,
}

static CONFIG_LOCK: Mutex<()> = Mutex::new(());
static STEP: Mutex<Option<&'static str>> = Mutex::new(None);

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|time| time.as_millis() as i64)
        .unwrap_or(0)
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(text)
}

fn home_dir() -> Result<PathBuf, String> {
    crate::dirs_home()
        .map(|home| PathBuf::from(home).join(".hari"))
        .ok_or_else(|| "The home folder can’t be found".into())
}

// ── Settings ─────────────────────────────────────────────────────────────

fn load_config(data: &Path) -> Config {
    fs::read(data.join(CONFIG))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn update_config(data: &Path, change: impl FnOnce(&mut Config)) -> Result<(), String> {
    let _guard = lock(&CONFIG_LOCK);
    let mut config = load_config(data);
    change(&mut config);
    fs::create_dir_all(data).map_err(text)?;
    let bytes = serde_json::to_vec_pretty(&config).map_err(text)?;
    let temporary = data.join(format!("{CONFIG}.tmp"));
    fs::write(&temporary, bytes).map_err(text)?;
    fs::rename(&temporary, data.join(CONFIG)).map_err(text)
}

fn credential(app: &AppHandle) -> Result<keyring::Entry, String> {
    keyring::Entry::new(KEYCHAIN_SERVICE, &app.config().identifier)
        .map_err(|_| "The credential store can’t be opened".into())
}

fn password(app: &AppHandle) -> Result<Option<String>, String> {
    match credential(app)?.get_password() {
        Ok(password) if !password.is_empty() => Ok(Some(password)),
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("The backup password can’t be read".into()),
    }
}

/// `owner/name`, also from a pasted address.
fn clean_repo(input: &str) -> Result<String, String> {
    let input = input.trim().trim_end_matches('/');
    let path = input.strip_prefix("https://github.com/").unwrap_or(input);
    let path = path.strip_suffix(".git").unwrap_or(path);
    let valid = |part: &str| {
        !part.is_empty()
            && !part.starts_with(['-', '.'])
            && part
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    };
    match path.split_once('/') {
        Some((owner, name)) if valid(owner) && valid(name) => Ok(path.to_string()),
        _ => Err("Write the repository as owner/name".into()),
    }
}

fn valid_time(time: &str) -> bool {
    let bytes = time.as_bytes();
    bytes.len() == 5
        && bytes[2] == b':'
        && [0, 1, 3, 4].iter().all(|at| bytes[*at].is_ascii_digit())
        && &time[..2] < "24"
        && &time[3..] < "60"
}

// ── GitHub ───────────────────────────────────────────────────────────────

fn check_private(root: &Path, repo: &str) -> Result<(), String> {
    let answer = crate::fs::gh_checked(root, &["api", &format!("repos/{repo}")])?;
    if is_private(&answer) {
        Ok(())
    } else {
        Err(format!(
            "{repo} is not private. Backups only go to a private repository."
        ))
    }
}

fn is_private(answer: &str) -> bool {
    serde_json::from_str::<Value>(answer)
        .ok()
        .and_then(|repo| repo.get("private").and_then(Value::as_bool))
        .unwrap_or(false)
}

/// None when the repository has no backups release yet.
fn assets(root: &Path, repo: &str) -> Result<Option<Vec<Asset>>, String> {
    let path = format!("repos/{repo}/releases/tags/{TAG}");
    match crate::fs::gh_checked(root, &["api", &path]) {
        Ok(answer) => parse_assets(&answer).map(Some),
        Err(error) if error.contains("HTTP 404") => Ok(None),
        Err(error) => Err(error),
    }
}

/// Hari's own files only, newest first.
fn parse_assets(answer: &str) -> Result<Vec<Asset>, String> {
    #[derive(Deserialize)]
    struct Release {
        assets: Vec<Asset>,
    }
    let release: Release = serde_json::from_str(answer).map_err(text)?;
    let mut assets = release.assets;
    assets.retain(|asset| is_backup_name(&asset.name));
    assets.sort_by(|a, b| b.name.cmp(&a.name));
    Ok(assets)
}

fn uploaded(assets: Vec<Asset>) -> Vec<Asset> {
    assets
        .into_iter()
        .filter(|asset| asset.state == "uploaded")
        .collect()
}

/// `hari-20261229-163000.haribackup`
fn is_backup_name(name: &str) -> bool {
    name.strip_prefix("hari-")
        .and_then(|name| name.strip_suffix(".haribackup"))
        .and_then(|stamp| stamp.split_once('-'))
        .is_some_and(|(day, time)| {
            let digits = |part: &str| part.bytes().all(|b| b.is_ascii_digit());
            day.len() == 8 && time.len() == 6 && digits(day) && digits(time)
        })
}

/// The files past the newest five. None when the new one is so small that
/// something may be missing from it.
fn to_delete(assets: &[Asset], new: &str) -> Option<Vec<String>> {
    let size = assets.iter().find(|asset| asset.name == new)?.size;
    let largest = assets.iter().map(|asset| asset.size).max()?;
    if size.saturating_mul(2) < largest {
        return None;
    }
    Some(
        assets
            .iter()
            .skip(KEEP)
            .map(|asset| asset.name.clone())
            .collect(),
    )
}

// ── Backing up ───────────────────────────────────────────────────────────

/// Only one backup or restore at a time.
struct Running<'a>(&'a AppHandle);

impl<'a> Running<'a> {
    fn start(app: &'a AppHandle, step: &'static str) -> Result<Self, String> {
        {
            let mut current = lock(&STEP);
            if current.is_some() {
                return Err("A backup or restore is already running".into());
            }
            *current = Some(step);
        }
        let _ = app.emit(EVENT, ());
        Ok(Self(app))
    }

    fn step(&self, step: &'static str) {
        *lock(&STEP) = Some(step);
        let _ = self.0.emit(EVENT, ());
    }
}

impl Drop for Running<'_> {
    fn drop(&mut self) {
        *lock(&STEP) = None;
        let _ = self.0.emit(EVENT, ());
    }
}

/// A folder that is gone again when the work ends, however it ends.
struct WorkFolder(PathBuf);

impl WorkFolder {
    fn create(path: PathBuf) -> io::Result<Self> {
        if path.exists() {
            fs::remove_dir_all(&path)?;
        }
        fs::create_dir_all(&path)?;
        Ok(Self(path))
    }
}

impl Drop for WorkFolder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Every file to pack, as its name in the backup and its place on disk.
/// Databases are left out: they need a consistent copy.
fn files(data: &Path, home: &Path) -> io::Result<Vec<(String, PathBuf)>> {
    fn walk(name: String, path: PathBuf, out: &mut Vec<(String, PathBuf)>) -> io::Result<()> {
        let kind = match fs::symlink_metadata(&path) {
            Ok(meta) => meta.file_type(),
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
            Err(error) => return Err(error),
        };
        if kind.is_file() {
            out.push((name, path));
        } else if kind.is_dir() {
            for entry in fs::read_dir(&path)? {
                let entry = entry?;
                let child = entry
                    .file_name()
                    .into_string()
                    .map_err(|_| io::Error::other("A file name can’t be read"))?;
                walk(format!("{name}/{child}"), entry.path(), out)?;
            }
        }
        Ok(())
    }
    let mut out = Vec::new();
    for item in swap::FILES.iter().chain(&swap::FOLDERS) {
        walk(format!("data/{item}"), data.join(item), &mut out)?;
    }
    for item in swap::HOME_FOLDERS {
        walk(format!("home/{item}"), home.join(item), &mut out)?;
    }
    Ok(out)
}

fn size_of(path: &Path) -> u64 {
    fs::metadata(path).map(|meta| meta.len()).unwrap_or(0)
}

fn need_space(dir: &Path, bytes: u64) -> Result<(), String> {
    match crate::mobile_share::free_space(dir) {
        Some(free) if free < bytes.saturating_add(SPARE) => Err(format!(
            "Not enough free disk space: about {} MB is needed for a moment",
            (bytes + SPARE) / (1024 * 1024)
        )),
        _ => Ok(()),
    }
}

/// Packs the data into `target` and reads it back once.
fn pack(
    data: &Path,
    home: &Path,
    work: &Path,
    target: &Path,
    password: &str,
    version: &str,
) -> Result<(), String> {
    let mut copies = Vec::new();
    for name in swap::DATABASES {
        let path = data.join(name);
        if !path.exists() {
            continue;
        }
        let copy = work.join(name);
        let source = Connection::open_with_flags(
            &path,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )
        .map_err(text)?;
        source.busy_timeout(Duration::from_secs(30)).map_err(text)?;
        source
            .execute("VACUUM INTO ?1", params![copy.to_string_lossy()])
            .map_err(text)?;
        copies.push((format!("data/{name}"), copy));
    }
    if !copies.iter().any(|(name, _)| name == "data/hari.db") {
        return Err("Hari’s database was not found".into());
    }
    let files = files(data, home).map_err(text)?;
    let bytes = copies
        .iter()
        .chain(&files)
        .map(|(_, path)| size_of(path))
        .sum();
    let manifest = serde_json::to_vec(&Manifest {
        format: FORMAT,
        version: version.into(),
        created: now_ms(),
        bytes,
    })
    .map_err(text)?;

    let mut names = vec![MANIFEST.to_string()];
    let mut writer = archive::Writer::create(target, password).map_err(text)?;
    writer
        .add(MANIFEST, manifest.len() as u64, &manifest[..])
        .map_err(text)?;
    for (name, path) in &copies {
        let file = fs::File::open(path).map_err(text)?;
        let size = file.metadata().map_err(text)?.len();
        writer.add(name, size, file).map_err(text)?;
        names.push(name.clone());
        let _ = fs::remove_file(path);
    }
    for (name, path) in &files {
        // In one go: a file may be saved again while this runs.
        let bytes = match fs::read(path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(error) => return Err(format!("{}: {error}", path.display())),
        };
        writer
            .add(name, bytes.len() as u64, &bytes[..])
            .map_err(text)?;
        names.push(name.clone());
    }
    writer.finish().map_err(text)?;

    let mut read = Vec::new();
    archive::read(target, password, |name, _| {
        if name != MANIFEST && (!swap::allowed(name) || archive::target(work, name).is_none()) {
            return Err(io::Error::other(format!("{name} can’t be backed up")));
        }
        read.push(name.to_string());
        Ok(())
    })
    .map_err(text)?;
    if read == names {
        Ok(())
    } else {
        Err("The backup didn’t read back correctly".into())
    }
}

/// Makes and uploads one backup. `prune` deletes the ones past the newest five.
fn back_up(app: &AppHandle, running: &Running, prune: bool) -> Result<(), String> {
    let data = data_dir(app)?;
    let result = upload_backup(app, running, &data, prune);
    let saved = update_config(&data, |config| match &result {
        Ok((bytes, notice)) => {
            config.last_backup = Some(now_ms());
            config.last_bytes = Some(*bytes);
            config.last_error = None;
            config.notice = notice.clone();
        }
        Err(error) => config.last_error = Some(error.clone()),
    });
    result.and(saved)
}

fn upload_backup(
    app: &AppHandle,
    running: &Running,
    data: &Path,
    prune: bool,
) -> Result<(u64, Option<String>), String> {
    update_config(data, |config| config.last_attempt = Some(now_ms()))?;
    let repo = clean_repo(&load_config(data).repo)?;
    let password = password(app)?.ok_or("Set a backup password first")?;
    check_private(data, &repo)?;

    running.step("Packing");
    let home = home_dir()?;
    let total: u64 = swap::DATABASES
        .iter()
        .map(|name| size_of(&data.join(name)) + size_of(&data.join(format!("{name}-wal"))))
        .chain(
            files(data, &home)
                .map_err(text)?
                .iter()
                .map(|(_, path)| size_of(path)),
        )
        .sum();
    need_space(data, total.saturating_mul(2))?;
    let work = WorkFolder::create(data.join(WORK)).map_err(text)?;
    let stamp: String = Connection::open_in_memory()
        .and_then(|db| {
            db.query_row("SELECT strftime('%Y%m%d-%H%M%S', 'now')", [], |row| {
                row.get(0)
            })
        })
        .map_err(text)?;
    let name = format!("hari-{stamp}.haribackup");
    let file = work.0.join(&name);
    let version = app.package_info().version.to_string();
    pack(data, &home, &work.0, &file, &password, &version)?;

    running.step("Uploading");
    if assets(data, &repo)?.is_none() {
        crate::fs::gh_quiet(
            data,
            &[
                "release",
                "create",
                TAG,
                "--repo",
                &repo,
                "--title",
                "Hari backups",
                "--notes",
                "Encrypted backups made by Hari (Settings → Storage).",
                "--latest=false",
            ],
        )?;
    }
    let bytes = size_of(&file);
    crate::fs::gh_quiet(
        data,
        &[
            "release",
            "upload",
            TAG,
            &file.to_string_lossy(),
            "--repo",
            &repo,
        ],
    )?;
    let all = uploaded(assets(data, &repo)?.unwrap_or_default());
    if !all
        .iter()
        .any(|asset| asset.name == name && asset.size == bytes)
    {
        return Err("The upload didn’t arrive complete".into());
    }
    if !prune {
        return Ok((bytes, None));
    }
    let Some(old) = to_delete(&all, &name) else {
        let notice =
            "This backup is much smaller than an earlier one, so no older backups were deleted.";
        return Ok((bytes, Some(notice.into())));
    };
    for name in old {
        // The backup itself is safe: the next run tries this again.
        if let Err(error) = crate::fs::gh_quiet(
            data,
            &[
                "release",
                "delete-asset",
                TAG,
                &name,
                "--repo",
                &repo,
                "--yes",
            ],
        ) {
            eprintln!("hari: old backup not deleted: {error}");
        }
    }
    Ok((bytes, None))
}

// ── Schedule ─────────────────────────────────────────────────────────────

/// The last time the clock showed `time`, in local time.
fn last_moment(time: &str) -> Option<i64> {
    let db = Connection::open_in_memory().ok()?;
    db.query_row(
        "WITH days(day) AS (VALUES ('+0 days'), ('-1 day'))
         SELECT MAX(moment) FROM (
           SELECT unixepoch(date('now', 'localtime', day) || ' ' || ?1, 'utc') AS moment FROM days
         ) WHERE moment <= unixepoch('now')",
        params![time],
        |row| row.get::<_, Option<i64>>(0),
    )
    .ok()?
    .map(|seconds| seconds * 1000)
}

fn is_due(config: &Config, moment: i64, now: i64) -> bool {
    config.enabled
        && moment >= config.scheduled_from
        && config.last_backup.is_none_or(|last| last < moment)
        && config
            .last_attempt
            .is_none_or(|last| last < moment || (now - last).abs() >= RETRY_MS)
}

pub fn init(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        if let Ok(data) = data_dir(&app) {
            let _ = fs::remove_dir_all(data.join(WORK));
        }
        loop {
            std::thread::sleep(Duration::from_secs(60));
            run_if_due(&app);
        }
    });
}

fn run_if_due(app: &AppHandle) {
    let Ok(data) = data_dir(app) else { return };
    let config = load_config(&data);
    if !config.enabled || !valid_time(&config.time) {
        return;
    }
    let Some(moment) = last_moment(&config.time) else {
        return;
    };
    if !is_due(&config, moment, now_ms()) {
        return;
    }
    let Ok(running) = Running::start(app, "Starting") else {
        return;
    };
    let Err(error) = back_up(app, &running, true) else {
        return;
    };
    eprintln!("hari: backup: {error}");
    // Once, not at every hourly try.
    if config.last_error.is_none() {
        let _ = tauri::async_runtime::block_on(crate::notifications::show_notification(
            app.clone(),
            "cloud-backup".into(),
            "Hari".into(),
            "The daily backup didn’t work".into(),
            "See Settings → Storage. Hari tries again in an hour.".into(),
            false,
        ));
    }
}

// ── Restoring ────────────────────────────────────────────────────────────

fn version_parts(version: &str) -> Vec<u64> {
    version
        .split(['-', '+'])
        .next()
        .unwrap_or_default()
        .split('.')
        .map(|part| part.parse().unwrap_or(0))
        .collect()
}

/// Unpacks and checks a backup into `target`; the app's data is not touched.
fn unpack(file: &Path, password: &str, target: &Path, version: &str) -> Result<(), String> {
    let mut seen_manifest = false;
    archive::read(file, password, |name, data| {
        if !seen_manifest {
            if name != MANIFEST {
                return Err(io::Error::other("This is not a Hari backup"));
            }
            let mut bytes = Vec::new();
            data.take(1024 * 1024).read_to_end(&mut bytes)?;
            let manifest: Manifest = serde_json::from_slice(&bytes)?;
            if manifest.format > FORMAT || version_parts(&manifest.version) > version_parts(version)
            {
                return Err(io::Error::other(format!(
                    "This backup was made by Hari {}. Update Hari first.",
                    manifest.version
                )));
            }
            need_space(target, manifest.bytes).map_err(io::Error::other)?;
            seen_manifest = true;
            return Ok(());
        }
        let path = archive::target(target, name)
            .filter(|_| swap::allowed(name))
            .ok_or_else(|| io::Error::other(format!("Unexpected file in the backup: {name}")))?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        io::copy(data, &mut fs::File::create_new(path)?)?;
        Ok(())
    })
    .map_err(text)?;
    for name in swap::DATABASES {
        let path = target.join("data").join(name);
        if !path.exists() {
            if name == "hari.db" {
                return Err("The backup has no database".into());
            }
            continue;
        }
        let result: String = Connection::open(&path)
            .and_then(|db| db.query_row("PRAGMA quick_check(1)", [], |row| row.get(0)))
            .map_err(text)?;
        if result != "ok" {
            return Err(format!("The database in the backup is damaged: {result}"));
        }
    }
    Ok(())
}

fn restore(app: &AppHandle, name: &str, other_password: Option<String>) -> Result<(), String> {
    if !is_backup_name(name) {
        return Err("This is not a Hari backup".into());
    }
    let running = Running::start(app, "Downloading")?;
    let data = data_dir(app)?;
    let stage = swap::stage(&data);
    if stage.join("old").exists() {
        return Err("An earlier restore isn’t finished. Restart Hari first.".into());
    }
    let repo = clean_repo(&load_config(&data).repo)?;
    let password = match other_password.filter(|password| !password.is_empty()) {
        Some(password) => password,
        None => password(app)?.ok_or("Set a backup password first")?,
    };
    let asset = uploaded(assets(&data, &repo)?.unwrap_or_default())
        .into_iter()
        .find(|asset| asset.name == name)
        .ok_or("That backup is no longer on GitHub")?;
    need_space(&data, asset.size)?;
    let folder = WorkFolder::create(stage).map_err(text)?;
    crate::fs::gh_quiet(
        &data,
        &[
            "release",
            "download",
            TAG,
            "--repo",
            &repo,
            "--pattern",
            name,
            "--dir",
            &folder.0.to_string_lossy(),
        ],
    )?;
    let file = folder.0.join(name);
    if size_of(&file) != asset.size {
        return Err("The download didn’t arrive complete".into());
    }

    running.step("Checking");
    let unpacked = swap::unpacked(&data);
    fs::create_dir_all(&unpacked).map_err(text)?;
    let version = app.package_info().version.to_string();
    unpack(&file, &password, &unpacked, &version)?;
    fs::remove_file(&file).map_err(text)?;

    back_up(app, &running, false).map_err(|error| {
        format!("Nothing was restored: today’s data couldn’t be backed up first. {error}")
    })?;

    swap::mark_ready(&data).map_err(text)?;
    // From here the folder belongs to the next start.
    std::mem::forget(folder);
    running.step("Restarting");
    std::mem::forget(running);
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(700));
        app.restart();
    });
    Ok(())
}

/// Called before anything opens the data. Never fails: problems show in
/// Settings → Storage.
pub fn apply_restore(identifier: &str) {
    let (Some(base), Ok(home)) = (
        crate::legacy_import::base_dirs().into_iter().next(),
        home_dir(),
    ) else {
        return;
    };
    let data = base.join(identifier);
    let Some(result) = swap::apply(&data, &home) else {
        return;
    };
    let _ = update_config(&data, |config| match result {
        Ok(()) => config.notice = Some("Your data was restored from a backup.".into()),
        Err(error) => {
            eprintln!("hari: restore: {error}");
            config.last_error = Some(error);
        }
    });
}

// ── Commands ─────────────────────────────────────────────────────────────

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(text)?
}

fn status(app: &AppHandle) -> Result<Status, String> {
    let config = load_config(&data_dir(app)?);
    Ok(Status {
        time: if valid_time(&config.time) {
            config.time
        } else {
            "22:00".into()
        },
        repo: config.repo,
        enabled: config.enabled,
        has_password: password(app)?.is_some(),
        last_backup: config.last_backup,
        last_bytes: config.last_bytes,
        last_error: config.last_error,
        notice: config.notice,
        step: *lock(&STEP),
    })
}

#[tauri::command(async)]
pub fn cloud_backup_status(app: AppHandle) -> Result<Status, String> {
    status(&app)
}

#[tauri::command]
pub async fn cloud_backup_configure(
    app: AppHandle,
    repo: String,
    time: String,
    enabled: bool,
) -> Result<Status, String> {
    blocking(move || {
        let data = data_dir(&app)?;
        if !valid_time(&time) {
            return Err("Pick a time".into());
        }
        let before = load_config(&data);
        let repo = if repo.trim().is_empty() && !enabled {
            String::new()
        } else {
            clean_repo(&repo)?
        };
        if !repo.is_empty() && repo != before.repo {
            check_private(&data, &repo)?;
        }
        if enabled && password(&app)?.is_none() {
            return Err("Set a backup password first".into());
        }
        update_config(&data, |config| {
            apply_settings(config, repo, time, enabled, now_ms())
        })?;
        let _ = app.emit(EVENT, ());
        status(&app)
    })
    .await
}

fn apply_settings(config: &mut Config, repo: String, time: String, enabled: bool, now: i64) {
    if config.repo != repo {
        config.last_backup = None;
        config.last_bytes = None;
        config.last_error = None;
        config.notice = None;
    }
    if config.time != time || (enabled && !config.enabled) {
        config.scheduled_from = now;
    }
    config.repo = repo;
    config.time = time;
    config.enabled = enabled;
}

#[tauri::command(async)]
pub fn cloud_backup_set_password(app: AppHandle, password: String) -> Result<Status, String> {
    if password.chars().count() < MIN_PASSWORD {
        return Err(format!("Use at least {MIN_PASSWORD} characters"));
    }
    credential(&app)?
        .set_password(&password)
        .map_err(|_| "The password couldn’t be saved")?;
    let _ = app.emit(EVENT, ());
    status(&app)
}

#[tauri::command]
pub async fn cloud_backup_now(app: AppHandle) -> Result<(), String> {
    blocking(move || {
        let running = Running::start(&app, "Starting")?;
        back_up(&app, &running, true)
    })
    .await
}

#[tauri::command]
pub async fn cloud_backup_list(app: AppHandle) -> Result<Vec<Asset>, String> {
    blocking(move || {
        let data = data_dir(&app)?;
        let repo = clean_repo(&load_config(&data).repo)?;
        Ok(uploaded(assets(&data, &repo)?.unwrap_or_default()))
    })
    .await
}

#[tauri::command]
pub async fn cloud_backup_restore(
    app: AppHandle,
    name: String,
    password: Option<String>,
) -> Result<(), String> {
    blocking(move || restore(&app, &name, password)).await
}

/// True at the first start after a restore: the window's settings must be
/// replaced by the ones from the backup.
#[tauri::command(async)]
pub fn cloud_backup_settings_restored(app: AppHandle) -> Result<bool, String> {
    Ok(swap::settings_restored(&data_dir(&app)?))
}

#[tauri::command(async)]
pub fn cloud_backup_settings_done(app: AppHandle) -> Result<(), String> {
    swap::settings_done(&data_dir(&app)?).map_err(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hari-backup-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn asset(day: u32, size: u64) -> Asset {
        Asset {
            name: format!("hari-202612{day:02}-220000.haribackup"),
            size,
            state: "uploaded".into(),
            created_at: String::new(),
        }
    }

    #[test]
    fn data_packs_and_unpacks_while_the_database_is_open() {
        let dir = temp();
        let (data, home, work) = (dir.join("data"), dir.join("home"), dir.join("work"));
        for folder in [&data.join("sakhas/a"), &home.join("whiteboards"), &work] {
            fs::create_dir_all(folder).unwrap();
        }
        let db = Connection::open(data.join("hari.db")).unwrap();
        db.execute_batch(
            "PRAGMA journal_mode = WAL; PRAGMA user_version = 7;
             CREATE TABLE notes (body TEXT); INSERT INTO notes VALUES ('kept');",
        )
        .unwrap();
        fs::write(data.join("sakhas/a/SOUL.md"), "soul").unwrap();
        fs::write(data.join("mobile-access.json"), "private").unwrap();
        fs::write(home.join("whiteboards/one.json"), "{}").unwrap();

        let file = work.join("backup");
        pack(&data, &home, &work, &file, "a long password", "0.16.9").unwrap();
        assert!(!work.join("hari.db").exists());

        let out = dir.join("out");
        fs::create_dir_all(&out).unwrap();
        unpack(&file, "a long password", &out, "0.16.10").unwrap();
        let copy = Connection::open(out.join("data/hari.db")).unwrap();
        let (body, version): (String, i64) = copy
            .query_row(
                "SELECT body, (SELECT user_version FROM pragma_user_version) FROM notes",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        assert_eq!((body.as_str(), version), ("kept", 7));
        assert_eq!(
            fs::read_to_string(out.join("data/sakhas/a/SOUL.md")).unwrap(),
            "soul"
        );
        assert!(out.join("home/whiteboards/one.json").exists());
        assert!(!out.join("data/mobile-access.json").exists());

        let older = dir.join("older");
        fs::create_dir_all(&older).unwrap();
        let error = unpack(&file, "a long password", &older, "0.16.8").unwrap_err();
        assert!(error.contains("Update Hari"), "{error}");
        assert!(!older.join("data").exists());
        drop((db, copy));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn repositories_are_cleaned_and_checked() {
        for input in [
            "me/backups",
            " https://github.com/me/backups.git ",
            "https://github.com/me/backups/",
        ] {
            assert_eq!(clean_repo(input).unwrap(), "me/backups");
        }
        for input in [
            "",
            "me",
            "me/",
            "me/a/b",
            "-x/a",
            "me/a b",
            "https://example.com/me/a",
        ] {
            assert!(clean_repo(input).is_err(), "{input}");
        }
        assert!(is_private(r#"{"private":true}"#));
        assert!(!is_private(r#"{"private":false}"#));
        assert!(!is_private("{}"));
        assert!(!is_private(""));
    }

    #[test]
    fn only_haris_own_files_are_listed_newest_first() {
        let answer = r#"{"assets":[
            {"name":"hari-20261201-220000.haribackup","size":5,"state":"uploaded","created_at":"2026-12-01T22:00:00Z"},
            {"name":"notes.zip","size":5,"state":"uploaded","created_at":"2026-12-01T22:00:00Z"},
            {"name":"hari-20261203-220000.haribackup","size":5,"state":"starter","created_at":"2026-12-03T22:00:00Z"},
            {"name":"hari-20261202-220000.haribackup","size":5,"state":"uploaded","created_at":"2026-12-02T22:00:00Z"}]}"#;
        let names: Vec<String> = uploaded(parse_assets(answer).unwrap())
            .into_iter()
            .map(|asset| asset.name)
            .collect();
        assert_eq!(
            names,
            [
                "hari-20261202-220000.haribackup",
                "hari-20261201-220000.haribackup"
            ]
        );
        for name in [
            "hari-1-2.haribackup",
            "hari-20261201-220000.zip",
            "x-hari-20261201-220000.haribackup",
        ] {
            assert!(!is_backup_name(name), "{name}");
        }
    }

    #[test]
    fn the_newest_five_stay_unless_the_new_one_is_suspiciously_small() {
        let mut all: Vec<Asset> = (1..=7).rev().map(|day| asset(day, 100)).collect();
        let new = all[0].name.clone();
        assert_eq!(
            to_delete(&all, &new),
            Some(vec![asset(2, 0).name, asset(1, 0).name])
        );
        all[0].size = 49;
        assert_eq!(to_delete(&all, &new), None);
        assert_eq!(to_delete(&all[..3], "missing"), None);
    }

    #[test]
    fn a_missed_time_runs_once_and_failures_wait_an_hour() {
        let moment = 10 * RETRY_MS;
        let mut config = Config {
            enabled: true,
            ..Config::default()
        };
        assert!(is_due(&config, moment, moment + 1));
        config.last_attempt = Some(moment + 1);
        assert!(!is_due(&config, moment, moment + 2));
        assert!(is_due(&config, moment, moment + 1 + RETRY_MS));
        config.last_backup = Some(moment + 5);
        assert!(!is_due(&config, moment, moment + 2 * RETRY_MS));
        assert!(is_due(
            &config,
            moment + 24 * RETRY_MS,
            moment + 24 * RETRY_MS
        ));
        config.scheduled_from = moment + 30 * RETRY_MS;
        assert!(!is_due(
            &config,
            moment + 24 * RETRY_MS,
            moment + 25 * RETRY_MS
        ));
        config.scheduled_from = 0;
        config.enabled = false;
        assert!(!is_due(
            &config,
            moment + 24 * RETRY_MS,
            moment + 25 * RETRY_MS
        ));
    }

    #[test]
    fn the_last_moment_is_within_a_day() {
        for time in ["00:00", "12:30", "23:59"] {
            assert!(valid_time(time));
            let ago = now_ms() - last_moment(time).unwrap();
            // 25 hours when the clocks went back.
            assert!((-1000..=25 * RETRY_MS).contains(&ago), "{time}: {ago}");
        }
        for time in ["", "24:00", "12:60", "1:00", "12-30", "ab:cd"] {
            assert!(!valid_time(time), "{time}");
        }
    }

    #[test]
    fn changing_settings_starts_the_schedule_afresh() {
        let mut config = Config {
            repo: "me/a".into(),
            time: "22:00".into(),
            enabled: true,
            last_backup: Some(1),
            ..Config::default()
        };
        apply_settings(&mut config, "me/a".into(), "22:00".into(), true, 50);
        assert_eq!((config.scheduled_from, config.last_backup), (0, Some(1)));
        apply_settings(&mut config, "me/a".into(), "21:00".into(), true, 60);
        assert_eq!((config.scheduled_from, config.last_backup), (60, Some(1)));
        apply_settings(&mut config, "me/b".into(), "21:00".into(), true, 70);
        assert_eq!((config.scheduled_from, config.last_backup), (60, None));
    }

    #[test]
    fn versions_compare_by_number() {
        assert!(version_parts("0.16.100") > version_parts("0.16.99"));
        assert!(version_parts("1.0.0-local2") == version_parts("1.0.0"));
    }
}
