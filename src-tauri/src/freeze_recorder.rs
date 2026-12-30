//! Fork (L-602): writes down when Hari stops answering, and when it is back.
//!
//! A frozen window leaves nothing behind once it is closed. A thread of its
//! own asks the window's thread and each workspace page for a sign of life
//! every few seconds, and appends to `freezes.log` in the app data folder when
//! one stays quiet and when it answers again, with the computer's free memory
//! and how long ago it woke from sleep. Nothing about chats, commands or
//! projects is written, and it only records: it never reloads or stops anything.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

use crate::resources::SystemMemory;

const LOG: &str = "freezes.log";
const TICK: Duration = Duration::from_secs(2);
/// Startup keeps the window's thread busy for a while; that is not a freeze.
const START_AFTER: Duration = Duration::from_secs(20);
const WINDOW_LIMIT: Duration = Duration::from_secs(5);
const PAGE_EVERY: Duration = Duration::from_secs(6);
const PAGE_LIMIT: Duration = Duration::from_secs(15);
/// A page that is reloaded meanwhile never answers the question it lost.
const ASK_AGAIN: Duration = Duration::from_secs(30);
/// A tick this late means the whole app stood still, this thread included.
const HELD_UP: Duration = Duration::from_secs(10);

#[derive(Debug, PartialEq, Eq)]
enum Change {
    Stopped,
    Back(Duration),
}

/// One thing that is asked for a sign of life. Times are on the awake clock.
#[derive(Default)]
struct Probe {
    /// When the question it has not answered yet was asked.
    waiting: Option<Duration>,
    last_ask: Option<Duration>,
    /// It answered at least once, so quiet means stopped, not still loading.
    seen: bool,
    stopped: bool,
}

impl Probe {
    /// Takes in whether it answered since the last tick. Returns whether to
    /// ask now, and what to write down.
    fn step(
        &mut self,
        now: Duration,
        answered: bool,
        every: Duration,
        limit: Duration,
    ) -> (bool, Option<Change>) {
        let mut change = None;
        if answered {
            if self.stopped {
                let since = self.waiting.unwrap_or(now);
                change = Some(Change::Back(now.saturating_sub(since)));
            }
            self.waiting = None;
            self.stopped = false;
            self.seen = true;
        } else if let Some(since) = self.waiting {
            if self.seen && !self.stopped && now.saturating_sub(since) >= limit {
                self.stopped = true;
                change = Some(Change::Stopped);
            }
        }
        let pause = if self.waiting.is_some() {
            ASK_AGAIN
        } else {
            every
        };
        let ask = self
            .last_ask
            .is_none_or(|last| now.saturating_sub(last) >= pause);
        if ask {
            self.last_ask = Some(now);
            self.waiting.get_or_insert(now);
        }
        (ask, change)
    }

    /// Starts the wait over: it had no chance to answer until now.
    fn excuse(&mut self, now: Duration) {
        if !self.stopped && self.waiting.is_some() {
            self.waiting = Some(now);
        }
    }

    fn waited(&self, now: Duration) -> Duration {
        self.waiting
            .map(|since| now.saturating_sub(since))
            .unwrap_or_default()
    }
}

#[derive(Default)]
struct Page {
    probe: Probe,
    answered: Arc<AtomicBool>,
}

pub fn init(app: &AppHandle) {
    let app = app.clone();
    let started = std::thread::Builder::new()
        .name("freeze-recorder".into())
        .spawn(move || record(&app));
    if let Err(error) = started {
        eprintln!("hari: freeze recorder: {error}");
    }
}

fn record(app: &AppHandle) {
    std::thread::sleep(START_AFTER);
    let clock = AwakeClock::new();
    let mut window = Probe::default();
    let window_answered = Arc::new(AtomicBool::new(false));
    let mut pages: HashMap<String, Page> = HashMap::new();
    let mut woke: Option<Duration> = None;
    let (mut last_awake, mut last_wall) = (clock.now(), Instant::now());
    loop {
        std::thread::sleep(TICK);
        let (now, wall) = (clock.now(), Instant::now());
        let awake_gap = now.saturating_sub(last_awake);
        let slept = wall.duration_since(last_wall).saturating_sub(awake_gap);
        (last_awake, last_wall) = (now, wall);
        let write = |what: String, woke: Option<Duration>| {
            let line = describe(
                &what,
                crate::resources::system_memory(),
                woke.map(|at| now.saturating_sub(at)),
            );
            crate::webview_recovery::append_log(app, LOG, &line);
        };
        if slept >= HELD_UP {
            woke = Some(now);
        }
        if awake_gap >= HELD_UP {
            write(
                format!("the whole app stood still for {} s", awake_gap.as_secs()),
                woke,
            );
            window.excuse(now);
        }

        let answered = window_answered.swap(false, Ordering::Relaxed);
        let (ask, change) = window.step(now, answered, TICK, WINDOW_LIMIT);
        if let Some(change) = change {
            write(sentence("the app's window thread", &change), woke);
        }
        if ask {
            let answered = window_answered.clone();
            let _ = app.run_on_main_thread(move || answered.store(true, Ordering::Relaxed));
        }
        // Questions to a page go through the window's thread.
        let window_quiet = awake_gap >= HELD_UP || window.waited(now) > TICK;

        let open = crate::window::workspace_windows(app);
        pages.retain(|label, _| open.iter().any(|window| window.label() == label));
        for label in open.iter().map(|window| window.label()) {
            let page = pages.entry(label.to_string()).or_default();
            if window_quiet {
                page.probe.excuse(now);
            }
            let answered = page.answered.swap(false, Ordering::Relaxed);
            let (ask, change) = page.probe.step(now, answered, PAGE_EVERY, PAGE_LIMIT);
            if let Some(change) = change {
                write(
                    sentence(&format!("the page in window {label}"), &change),
                    woke,
                );
            }
            if ask {
                if let Some(webview) = app.get_webview(label) {
                    let answered = page.answered.clone();
                    let _ = webview.eval_with_callback("1", move |_| {
                        answered.store(true, Ordering::Relaxed);
                    });
                }
            }
        }
    }
}

fn sentence(who: &str, change: &Change) -> String {
    match change {
        Change::Stopped => format!("{who} stopped answering"),
        Change::Back(after) => format!("{who} answers again after {} s", after.as_secs()),
    }
}

fn describe(what: &str, memory: Option<SystemMemory>, since_wake: Option<Duration>) -> String {
    let gb = |bytes: u64| bytes as f64 / 1_073_741_824.0;
    let mut line = what.to_string();
    if let Some(memory) = memory {
        line.push_str(&format!(
            "; {:.1} of {:.1} GB RAM free, {:.1} of {:.1} GB reserved",
            gb(memory.free_ram),
            gb(memory.total_ram),
            gb(memory.commit_limit.saturating_sub(memory.free_commit)),
            gb(memory.commit_limit),
        ));
    }
    if let Some(since) = since_wake {
        line.push_str(&format!("; woke from sleep {} s before", since.as_secs()));
    }
    line
}

/// Time the computer spent awake, so a night asleep is not a freeze.
struct AwakeClock {
    #[cfg(not(windows))]
    start: Instant,
}

impl AwakeClock {
    fn new() -> Self {
        Self {
            #[cfg(not(windows))]
            start: Instant::now(),
        }
    }

    #[cfg(windows)]
    fn now(&self) -> Duration {
        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn QueryUnbiasedInterruptTime(time: *mut u64) -> i32;
        }
        let mut ticks = 0u64;
        // SAFETY: `ticks` is a valid out-pointer for the call's duration.
        unsafe { QueryUnbiasedInterruptTime(&mut ticks) };
        // Units of 100 ns.
        Duration::from_micros(ticks / 10)
    }

    /// `Instant` stands still during sleep on macOS and Linux.
    #[cfg(not(windows))]
    fn now(&self) -> Duration {
        self.start.elapsed()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn s(seconds: u64) -> Duration {
        Duration::from_secs(seconds)
    }

    #[test]
    fn writes_down_a_stop_once_and_the_return_with_its_length() {
        let mut probe = Probe::default();
        assert_eq!(probe.step(s(0), false, s(2), s(5)), (true, None));
        assert_eq!(probe.step(s(2), true, s(2), s(5)), (true, None));
        assert_eq!(probe.step(s(4), false, s(2), s(5)), (false, None));
        assert_eq!(
            probe.step(s(8), false, s(2), s(5)),
            (false, Some(Change::Stopped))
        );
        assert_eq!(probe.step(s(10), false, s(2), s(5)), (false, None));
        assert_eq!(probe.step(s(32), false, s(2), s(5)), (true, None));
        assert_eq!(
            probe.step(s(164), true, s(2), s(5)),
            (true, Some(Change::Back(s(162))))
        );
        assert_eq!(probe.step(s(166), true, s(2), s(5)), (true, None));
    }

    #[test]
    fn a_page_that_never_answered_is_still_loading() {
        let mut probe = Probe::default();
        probe.step(s(0), false, s(6), s(15));
        assert_eq!(probe.step(s(20), false, s(6), s(15)), (false, None));
    }

    #[test]
    fn a_page_is_not_blamed_while_the_window_is_stuck() {
        let mut probe = Probe::default();
        probe.step(s(0), true, s(6), s(15));
        probe.excuse(s(100));
        assert_eq!(probe.step(s(110), false, s(6), s(15)).1, None);
        assert_eq!(
            probe.step(s(115), false, s(6), s(15)).1,
            Some(Change::Stopped)
        );
    }

    #[test]
    fn lines_carry_memory_and_time_since_waking() {
        let gb = 1_073_741_824;
        let memory = SystemMemory {
            free_ram: 2 * gb,
            total_ram: 32 * gb,
            free_commit: 5 * gb,
            commit_limit: 50 * gb,
        };
        assert_eq!(
            describe("it stopped", Some(memory), Some(s(40))),
            "it stopped; 2.0 of 32.0 GB RAM free, 45.0 of 50.0 GB reserved; woke from sleep 40 s before"
        );
        assert_eq!(describe("it stopped", None, None), "it stopped");
    }

    #[test]
    fn the_awake_clock_moves() {
        let clock = AwakeClock::new();
        let start = clock.now();
        std::thread::sleep(Duration::from_millis(60));
        let moved = clock.now().saturating_sub(start);
        assert!(
            moved >= Duration::from_millis(30) && moved < s(30),
            "{moved:?}"
        );
    }
}
