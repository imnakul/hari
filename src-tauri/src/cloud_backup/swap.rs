//! Restoring (L-598): the unpacked backup waits in `cloud-restore/new`, and
//! the next start puts it in place before any database is opened.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

pub const DATABASES: [&str; 2] = ["hari.db", "activity.db"];
pub const FILES: [&str; 7] = [
    "settings-backup.json",
    "share-settings.json",
    "share-bar.json",
    "phone-apps.json",
    "phone-minimal.json",
    "idle-hibernate.json",
    "webhooks.json",
];
pub const FOLDERS: [&str; 5] = [
    "sakhas",
    "note-assets",
    "project-logos",
    "backgrounds",
    "wallpaper",
];
/// In `~/.hari`.
pub const HOME_FOLDERS: [&str; 1] = ["whiteboards"];

const STAGE: &str = "cloud-restore";
const READY: &str = "ready";
const SETTINGS_FLAG: &str = "cloud-restore-settings";
/// The app that is closing still holds the database for a moment.
const WAIT: Duration = Duration::from_secs(20);

pub fn stage(data: &Path) -> PathBuf {
    data.join(STAGE)
}

pub fn unpacked(data: &Path) -> PathBuf {
    stage(data).join("new")
}

/// Only what a backup holds may be restored.
pub fn allowed(name: &str) -> bool {
    let mut parts = name.split('/');
    match (parts.next(), parts.next()) {
        (Some("data"), Some(item)) => {
            let nested = parts.next().is_some();
            if nested {
                FOLDERS.contains(&item)
            } else {
                DATABASES.contains(&item) || FILES.contains(&item)
            }
        }
        (Some("home"), Some(item)) => HOME_FOLDERS.contains(&item) && parts.next().is_some(),
        _ => false,
    }
}

pub fn mark_ready(data: &Path) -> io::Result<()> {
    fs::write(stage(data).join(READY), b"1")
}

pub fn settings_restored(data: &Path) -> bool {
    data.join(SETTINGS_FLAG).exists()
}

pub fn settings_done(data: &Path) -> io::Result<()> {
    fs::remove_file(data.join(SETTINGS_FLAG))
}

/// None when nothing waits; otherwise whether the restore worked.
pub fn apply(data: &Path, home: &Path) -> Option<Result<(), String>> {
    apply_within(data, home, WAIT)
}

fn apply_within(data: &Path, home: &Path, wait: Duration) -> Option<Result<(), String>> {
    let stage = stage(data);
    if !stage.join(READY).exists() {
        // A download that was cut off. An `old` folder would hold live data.
        if stage.exists() && !stage.join("old").exists() {
            let _ = fs::remove_dir_all(&stage);
        }
        return None;
    }
    let mut moves = Vec::new();
    let result = swap(data, home, &stage, wait, &mut moves)
        .and_then(|()| fs::write(data.join(SETTINGS_FLAG), b"1"));
    if let Err(error) = result {
        let mut stuck = false;
        for (from, to) in moves.iter().rev() {
            stuck |= move_path(to, from).is_err();
        }
        // What an earlier start, cut off, had already set aside.
        for (group, place) in [("data", data), ("home", home)] {
            stuck |= put_back(
                &stage.join("old").join(group),
                &stage.join("new").join(group),
                place,
            )
            .is_err();
        }
        if stuck {
            // Both sets are still in the folder: the next start goes on.
            return Some(Err(format!("The restore stopped halfway: {error}")));
        }
        let _ = fs::remove_file(stage.join(READY));
        let _ = fs::remove_dir_all(&stage);
        return Some(Err(format!("Nothing was restored: {error}")));
    }
    let _ = fs::remove_file(stage.join(READY));
    let _ = fs::remove_dir_all(&stage);
    Some(Ok(()))
}

fn put_back(old: &Path, new: &Path, place: &Path) -> io::Result<()> {
    let entries = match fs::read_dir(old) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(error) => return Err(error),
    };
    for entry in entries {
        let entry = entry?;
        let current = place.join(entry.file_name());
        if current.exists() {
            fs::create_dir_all(new)?;
            move_path(&current, &new.join(entry.file_name()))?;
        }
        move_path(&entry.path(), &current)?;
    }
    Ok(())
}

type Moves = Vec<(PathBuf, PathBuf)>;

fn swap(
    data: &Path,
    home: &Path,
    stage: &Path,
    wait: Duration,
    moves: &mut Moves,
) -> io::Result<()> {
    let items = DATABASES
        .iter()
        .chain(&FILES)
        .chain(&FOLDERS)
        .map(|item| ("data", *item, data))
        .chain(HOME_FOLDERS.iter().map(|item| ("home", *item, home)));
    let until = Instant::now() + wait;
    for (group, item, place) in items {
        let new = stage.join("new").join(group).join(item);
        // Not in the backup, or put in place before the last start was cut off.
        if !new.exists() {
            continue;
        }
        let old = stage.join("old").join(group);
        fs::create_dir_all(&old)?;
        fs::create_dir_all(place)?;
        // A database left with another one's log would be damaged by it.
        let names = if DATABASES.contains(&item) {
            vec![
                item.to_string(),
                format!("{item}-wal"),
                format!("{item}-shm"),
            ]
        } else {
            vec![item.to_string()]
        };
        for name in names {
            let current = place.join(&name);
            if !current.exists() {
                continue;
            }
            // Never over what an earlier, cut-off start set aside.
            let mut kept = old.join(&name);
            if kept.exists() {
                kept = old.join(format!("{name}.{}", uuid::Uuid::new_v4()));
            }
            // The first move also tells whether the closing app let go.
            loop {
                match move_path(&current, &kept) {
                    Ok(()) => break,
                    Err(_) if Instant::now() < until => {
                        std::thread::sleep(Duration::from_millis(250));
                    }
                    Err(error) => return Err(error),
                }
            }
            moves.push((current, kept));
        }
        let current = place.join(item);
        move_path(&new, &current)?;
        moves.push((new, current));
    }
    Ok(())
}

/// Renames, or copies when the home folder is on another drive.
fn move_path(from: &Path, to: &Path) -> io::Result<()> {
    let Err(error) = fs::rename(from, to) else {
        return Ok(());
    };
    if error.kind() != io::ErrorKind::CrossesDevices {
        return Err(error);
    }
    if let Err(error) = copy_all(from, to) {
        let _ = remove(to);
        return Err(error);
    }
    remove(from)
}

fn remove(path: &Path) -> io::Result<()> {
    if path.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    }
}

fn copy_all(from: &Path, to: &Path) -> io::Result<()> {
    if !from.is_dir() {
        return fs::copy(from, to).map(|_| ());
    }
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        copy_all(&entry.path(), &to.join(entry.file_name()))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Folder(PathBuf);
    impl Folder {
        fn new() -> Self {
            let dir = std::env::temp_dir().join(format!("hari-swap-{}", uuid::Uuid::new_v4()));
            fs::create_dir_all(dir.join("data")).unwrap();
            fs::create_dir_all(dir.join("home")).unwrap();
            Self(dir)
        }
        fn data(&self) -> PathBuf {
            self.0.join("data")
        }
        fn home(&self) -> PathBuf {
            self.0.join("home")
        }
        fn put(&self, name: &str, text: &str) {
            let path = self.0.join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        }
        fn text(&self, name: &str) -> Option<String> {
            fs::read_to_string(self.0.join(name)).ok()
        }
        fn apply(&self) -> Option<Result<(), String>> {
            apply_within(&self.data(), &self.home(), Duration::ZERO)
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn staged() -> Folder {
        let folder = Folder::new();
        folder.put("data/hari.db", "now");
        folder.put("data/hari.db-wal", "now log");
        folder.put("data/sakhas/a/SOUL.md", "now");
        folder.put("data/share-bar.json", "stays");
        folder.put("home/whiteboards/one.json", "now");
        folder.put("data/cloud-restore/new/data/hari.db", "backup");
        folder.put("data/cloud-restore/new/data/sakhas/b/SOUL.md", "backup");
        folder.put("data/cloud-restore/new/home/whiteboards/two.json", "backup");
        folder
    }

    #[test]
    fn a_waiting_restore_replaces_the_data_once() {
        let folder = staged();
        mark_ready(&folder.data()).unwrap();
        assert_eq!(folder.apply(), Some(Ok(())));
        assert_eq!(folder.text("data/hari.db").as_deref(), Some("backup"));
        assert_eq!(folder.text("data/hari.db-wal"), None);
        assert_eq!(folder.text("data/sakhas/a/SOUL.md"), None);
        assert_eq!(
            folder.text("data/sakhas/b/SOUL.md").as_deref(),
            Some("backup")
        );
        assert_eq!(folder.text("data/share-bar.json").as_deref(), Some("stays"));
        assert_eq!(
            folder.text("home/whiteboards/two.json").as_deref(),
            Some("backup")
        );
        assert!(!stage(&folder.data()).exists());
        assert!(settings_restored(&folder.data()));
        settings_done(&folder.data()).unwrap();
        assert_eq!(folder.apply(), None);
    }

    #[test]
    fn an_unfinished_download_is_removed_and_changes_nothing() {
        let folder = staged();
        assert_eq!(folder.apply(), None);
        assert!(!stage(&folder.data()).exists());
        assert_eq!(folder.text("data/hari.db").as_deref(), Some("now"));
    }

    #[test]
    fn a_start_that_was_cut_off_goes_on() {
        let folder = staged();
        mark_ready(&folder.data()).unwrap();
        // The database had been set aside, its log had not.
        folder.put("data/cloud-restore/old/data/hari.db", "now");
        fs::remove_file(folder.data().join("hari.db")).unwrap();
        assert_eq!(folder.apply(), Some(Ok(())));
        assert_eq!(folder.text("data/hari.db").as_deref(), Some("backup"));
        assert_eq!(folder.text("data/hari.db-wal"), None);
    }

    #[cfg(windows)]
    #[test]
    fn a_failure_after_a_cut_off_start_loses_nothing() {
        use std::os::windows::fs::OpenOptionsExt;
        let folder = staged();
        mark_ready(&folder.data()).unwrap();
        // The database had been replaced before the start was cut off.
        folder.put("data/cloud-restore/old/data/hari.db", "now");
        folder.put("data/hari.db", "backup");
        fs::remove_file(folder.data().join("hari.db-wal")).unwrap();
        fs::remove_file(folder.data().join("cloud-restore/new/data/hari.db")).unwrap();
        let held = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(folder.data().join("sakhas/a/SOUL.md"))
            .unwrap();
        assert!(matches!(folder.apply(), Some(Err(_))));
        drop(held);
        assert_eq!(folder.text("data/hari.db").as_deref(), Some("now"));
        assert_eq!(folder.text("data/sakhas/a/SOUL.md").as_deref(), Some("now"));
        assert!(!stage(&folder.data()).exists());
    }

    #[cfg(windows)]
    #[test]
    fn a_file_in_use_puts_everything_back() {
        use std::os::windows::fs::OpenOptionsExt;
        let folder = staged();
        mark_ready(&folder.data()).unwrap();
        // No sharing: the folder that holds it can't be moved.
        let held = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(folder.data().join("sakhas/a/SOUL.md"))
            .unwrap();
        assert!(matches!(folder.apply(), Some(Err(_))));
        drop(held);
        assert_eq!(folder.text("data/hari.db").as_deref(), Some("now"));
        assert_eq!(folder.text("data/hari.db-wal").as_deref(), Some("now log"));
        assert_eq!(folder.text("data/sakhas/a/SOUL.md").as_deref(), Some("now"));
        assert!(!stage(&folder.data()).exists());
        assert!(!settings_restored(&folder.data()));
    }

    #[test]
    fn only_backed_up_names_are_allowed() {
        for name in ["data/hari.db", "data/sakhas/a/b.md", "home/whiteboards/x"] {
            assert!(allowed(name), "{name}");
        }
        for name in [
            "hari.db",
            "data/mobile-access.json",
            "data/hari.db/x",
            "home/x/y",
            "data",
            "home/whiteboards",
        ] {
            assert!(!allowed(name), "{name}");
        }
    }
}
