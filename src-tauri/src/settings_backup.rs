//! Fork (L-591): a copy of the window's settings outside the browser storage.
//!
//! The project list and most settings live in the webview's localStorage. When
//! that storage is lost, `src/boot.ts` puts them back from this file.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use serde_json::Value;
use tauri::Manager;

const FILE: &str = "settings-backup.json";
const PREVIOUS: &str = "settings-backup.previous.json";
const MAX_BYTES: usize = 8 * 1024 * 1024;
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[tauri::command(async)]
pub fn settings_backup_load(app: tauri::AppHandle) -> Result<Option<Value>, String> {
    load(&data_dir(&app)?)
}

#[tauri::command(async)]
pub fn settings_backup_save(app: tauri::AppHandle, backup: Value) -> Result<(), String> {
    save(&data_dir(&app)?, &backup)
}

fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn is_backup(value: &Value) -> bool {
    value.get("entries").is_some_and(Value::is_object)
}

/// `None` when the file does not exist; an error when it cannot be used.
fn read(path: &Path) -> Result<Option<Value>, String> {
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.to_string()),
    };
    let value: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    if !is_backup(&value) {
        return Err("The settings copy has no entries".into());
    }
    Ok(Some(value))
}

fn load(dir: &Path) -> Result<Option<Value>, String> {
    match read(&dir.join(FILE)) {
        Ok(Some(value)) => Ok(Some(value)),
        Ok(None) => read(&dir.join(PREVIOUS)),
        Err(error) => match read(&dir.join(PREVIOUS)) {
            Ok(Some(value)) => Ok(Some(value)),
            _ => Err(error),
        },
    }
}

fn save(dir: &Path, backup: &Value) -> Result<(), String> {
    if !is_backup(backup) {
        return Err("The settings copy must have entries".into());
    }
    let mut bytes = serde_json::to_vec_pretty(backup).map_err(|e| e.to_string())?;
    bytes.push(b'\n');
    if bytes.len() > MAX_BYTES {
        return Err("The settings copy is too large".into());
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let path = dir.join(FILE);
    keep_previous(dir, &path);
    write_atomic(dir, &path, &bytes)
}

/// Best effort, at most once a day, and only from a file that still reads.
fn keep_previous(dir: &Path, path: &Path) {
    let previous = dir.join(PREVIOUS);
    let recent = std::fs::metadata(&previous)
        .and_then(|meta| meta.modified())
        .ok()
        .and_then(|time| SystemTime::now().duration_since(time).ok())
        .is_some_and(|age| age < DAY);
    if recent || !matches!(read(path), Ok(Some(_))) {
        return;
    }
    if let Ok(bytes) = std::fs::read(path) {
        let _ = write_atomic(dir, &previous, &bytes);
    }
}

fn write_atomic(dir: &Path, path: &Path, bytes: &[u8]) -> Result<(), String> {
    let temporary = dir.join(format!(".monocode-{}.tmp", uuid::Uuid::new_v4()));
    let written = std::fs::File::create(&temporary)
        .and_then(|mut file| {
            file.write_all(bytes)?;
            file.sync_all()
        })
        .and_then(|()| std::fs::rename(&temporary, path));
    written.map_err(|error| {
        let _ = std::fs::remove_file(&temporary);
        error.to_string()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn temp_dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("settings-backup-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn saves_and_loads_leaving_no_temporary_files() {
        let dir = temp_dir();
        assert_eq!(load(&dir).unwrap(), None);
        let first = json!({ "version": 1, "entries": { "a": "1" } });
        let second = json!({ "version": 1, "entries": { "a": "2" } });
        save(&dir, &first).unwrap();
        save(&dir, &second).unwrap();
        assert_eq!(load(&dir).unwrap(), Some(second));
        assert_eq!(read(&dir.join(PREVIOUS)).unwrap(), Some(first));
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 2);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_damaged_file_falls_back_to_the_previous_one() {
        let dir = temp_dir();
        std::fs::write(dir.join(FILE), "{ cut off").unwrap();
        assert!(load(&dir).is_err());
        let good = json!({ "entries": { "a": "1" } });
        std::fs::write(dir.join(PREVIOUS), good.to_string()).unwrap();
        assert_eq!(load(&dir).unwrap(), Some(good.clone()));
        // Saving over the damaged file must not replace the good previous copy.
        save(&dir, &json!({ "entries": {} })).unwrap();
        assert_eq!(read(&dir.join(PREVIOUS)).unwrap(), Some(good));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn refuses_something_that_is_not_a_settings_copy() {
        let dir = temp_dir();
        assert!(save(&dir, &json!([])).is_err());
        assert!(save(&dir, &json!({ "entries": 1 })).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
