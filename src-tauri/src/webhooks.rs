//! Fork (L-590): GitHub tells Hari about changes through the user's own tunnel.
//!
//! Off by default. A loopback-only listener the tunnel points at: it accepts
//! only messages signed with this computer's secret, for repositories the user
//! connected, and passes on only "something changed here". The real state is
//! then read with `gh` (see `follow.rs`), so a message can never put words in
//! the app. The secret and the address live in the system credential store.
use crate::follow::valid_repo;
use ring::{digest, hmac};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    io::{Read, Write},
    path::PathBuf,
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State};

const DEFAULT_PORT: u16 = 8787;
const SERVICE: &str = "com.nakulsrivastava.hari.webhooks";
const EVENT: &str = "hari-webhook";
const HOOK_PATH: &str = "/hooks/github";
const HEALTH_PATH: &str = "/hooks/health";
const HOOK_EVENTS: [&str; 4] = [
    "pull_request",
    "pull_request_review",
    "check_suite",
    "workflow_run",
];
const MAX_BODY: usize = 2 * 1024 * 1024;
const MAX_IN_FLIGHT: usize = 8;
const MAX_REMEMBERED: usize = 200;
const MAX_REPOS: usize = 30;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManagedRepo {
    repo: String,
    hook_id: u64,
    /// Fingerprint of the address the webhook was made with, so a changed one
    /// is noticed without writing the address to this file.
    address: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Config {
    enabled: bool,
    port: u16,
    #[serde(default)]
    repos: Vec<ManagedRepo>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            enabled: false,
            port: DEFAULT_PORT,
            repos: Vec::new(),
        }
    }
}

/// Kept in the system credential store, never in a file.
#[derive(Clone, Default, Serialize, Deserialize)]
struct Private {
    secret: String,
    host: String,
}

struct Inner {
    config: Config,
    private: Private,
    server: Option<Arc<tiny_http::Server>>,
    error: Option<String>,
    seen: VecDeque<String>,
    /// Lower-case repository → when its last genuine message came, in ms.
    last_event: HashMap<String, u64>,
}

#[derive(Clone)]
pub struct Webhooks {
    inner: Arc<Mutex<Inner>>,
    /// One settings change at a time: two could leave two hooks behind.
    changing: Arc<Mutex<()>>,
    in_flight: Arc<AtomicUsize>,
    path: PathBuf,
    account: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepoStatus {
    repo: String,
    current: bool,
    last_event_at: Option<u64>,
}

#[derive(Serialize)]
pub struct WebhooksStatus {
    enabled: bool,
    running: bool,
    port: u16,
    host: String,
    error: Option<String>,
    repos: Vec<RepoStatus>,
}

/// All a message may tell the windows.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct Change {
    repo: String,
    event: String,
    numbers: Vec<u64>,
    git_ref: Option<String>,
    run_id: Option<u64>,
}

impl Webhooks {
    fn lock(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn status(&self) -> WebhooksStatus {
        let inner = self.lock();
        let address = fingerprint(&inner.private.host);
        WebhooksStatus {
            enabled: inner.config.enabled,
            running: inner.server.is_some(),
            port: inner.config.port,
            host: inner.private.host.clone(),
            error: inner.error.clone(),
            repos: inner
                .config
                .repos
                .iter()
                .map(|managed| RepoStatus {
                    repo: managed.repo.clone(),
                    current: managed.address == address,
                    last_event_at: inner
                        .last_event
                        .get(&managed.repo.to_ascii_lowercase())
                        .copied(),
                })
                .collect(),
        }
    }
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex(text: &str) -> Option<Vec<u8>> {
    if text.len() % 2 != 0 || !text.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    (0..text.len())
        .step_by(2)
        .map(|at| u8::from_str_radix(&text[at..at + 2], 16).ok())
        .collect()
}

fn fingerprint(host: &str) -> String {
    hex(&digest::digest(&digest::SHA256, hook_url(host).as_bytes()).as_ref()[..8])
}

fn hook_url(host: &str) -> String {
    format!("https://{host}{HOOK_PATH}")
}

fn valid_host(host: &str) -> bool {
    host.len() <= 253
        && host.contains('.')
        && host.split('.').all(|label| {
            !label.is_empty()
                && label.len() <= 63
                && !label.starts_with('-')
                && !label.ends_with('-')
                && label
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        })
        && host
            .rsplit('.')
            .next()
            .is_some_and(|end| end.bytes().any(|b| b.is_ascii_lowercase()))
}

fn entry(account: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, account)
        .map_err(|_| "The system credential store is not available".to_string())
}

fn read_private(account: &str) -> Result<Private, String> {
    match entry(account)?.get_password() {
        Ok(text) => serde_json::from_str(&text)
            .map_err(|_| "The saved webhook secret can't be read".to_string()),
        Err(keyring::Error::NoEntry) => Ok(Private::default()),
        Err(_) => Err("The system credential store is not available".into()),
    }
}

fn write_private(account: &str, private: &Private) -> Result<(), String> {
    let text = serde_json::to_string(private).map_err(|e| e.to_string())?;
    entry(account)?
        .set_password(&text)
        .map_err(|_| "Could not save to the system credential store".to_string())
}

fn save(webhooks: &Webhooks, config: &Config) -> Result<(), String> {
    let bytes = serde_json::to_vec(config).map_err(|e| e.to_string())?;
    let parent = webhooks.path.parent().ok_or("Invalid settings path")?;
    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let temporary = parent.join(format!(".webhooks-{}.tmp", uuid::Uuid::new_v4()));
    std::fs::write(&temporary, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&temporary, &webhooks.path).map_err(|e| {
        let _ = std::fs::remove_file(&temporary);
        e.to_string()
    })
}

pub fn init(app: &AppHandle) -> Result<(), String> {
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let path = data.join("webhooks.json");
    let config: Config = std::fs::read(&path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    let account = app.config().identifier.clone();
    let enabled = config.enabled;
    // Nobody who never switched this on is asked for anything.
    let private = if enabled || !config.repos.is_empty() {
        read_private(&account)
    } else {
        Ok(Private::default())
    };
    let error = private.as_ref().err().cloned();
    let webhooks = Webhooks {
        inner: Arc::new(Mutex::new(Inner {
            config,
            private: private.unwrap_or_default(),
            server: None,
            error: error.clone(),
            seen: VecDeque::new(),
            last_event: HashMap::new(),
        })),
        changing: Arc::new(Mutex::new(())),
        in_flight: Arc::new(AtomicUsize::new(0)),
        path,
        account,
    };
    app.manage(webhooks.clone());
    if enabled && error.is_none() {
        if let Err(problem) = start(app, &webhooks) {
            webhooks.lock().error = Some(problem);
        }
    }
    Ok(())
}

fn start(app: &AppHandle, webhooks: &Webhooks) -> Result<(), String> {
    stop(webhooks);
    let port = webhooks.lock().config.port;
    if webhooks.lock().private.secret.is_empty() {
        return Err("Switch webhooks off and on again to make a new secret".into());
    }
    let server = Arc::new(tiny_http::Server::http(("127.0.0.1", port)).map_err(|_| {
        format!(
            "Port {port} is used by another program. Choose another port here and in your tunnel."
        )
    })?);
    {
        let mut inner = webhooks.lock();
        inner.server = Some(server.clone());
        inner.error = None;
    }
    let app = app.clone();
    let webhooks = webhooks.clone();
    std::thread::Builder::new()
        .name("webhooks".into())
        .spawn(move || {
            for request in server.incoming_requests() {
                let Some(slot) = Slot::take(&webhooks.in_flight) else {
                    respond(request, 503, "Busy");
                    continue;
                };
                let app = app.clone();
                let webhooks = webhooks.clone();
                let _ = std::thread::Builder::new()
                    .name("webhook".into())
                    .spawn(move || {
                        let _slot = slot;
                        handle(&app, &webhooks, request);
                    });
            }
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn stop(webhooks: &Webhooks) {
    let mut inner = webhooks.lock();
    if let Some(server) = inner.server.take() {
        server.unblock();
    }
    inner.seen.clear();
    inner.last_event.clear();
}

/// One of the few requests handled at once; given back however handling ends.
struct Slot(Arc<AtomicUsize>);

impl Slot {
    fn take(count: &Arc<AtomicUsize>) -> Option<Self> {
        count
            .try_update(Ordering::AcqRel, Ordering::Acquire, |now| {
                (now < MAX_IN_FLIGHT).then_some(now + 1)
            })
            .ok()
            .map(|_| Self(count.clone()))
    }
}

impl Drop for Slot {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
    }
}

fn header(request: &tiny_http::Request, name: &'static str) -> Option<String> {
    request
        .headers()
        .iter()
        .find(|h| h.field.equiv(name))
        .map(|h| h.value.as_str().to_string())
}

fn respond(request: tiny_http::Request, status: u16, body: &str) {
    let _ = request.respond(tiny_http::Response::from_string(body).with_status_code(status));
}

/// The bytes of a well-formed `sha256=<64 hex>` header.
fn signature(header: Option<&str>) -> Option<Vec<u8>> {
    header
        .and_then(|value| value.strip_prefix("sha256="))
        .filter(|value| value.len() == 64)
        .and_then(unhex)
}

/// Compares in constant time (`ring` does), over the bytes as they came.
fn genuine(secret: &str, body: &[u8], signature: &[u8]) -> bool {
    !secret.is_empty()
        && hmac::verify(
            &hmac::Key::new(hmac::HMAC_SHA256, secret.as_bytes()),
            body,
            signature,
        )
        .is_ok()
}

/// Proves to the reachability test that the public address ends here. The
/// fixed prefix keeps it from ever signing something that reads as a message.
fn health_answer(secret: &str, nonce: &str) -> Option<String> {
    if secret.is_empty() || nonce.len() != 32 || unhex(nonce).is_none() {
        return None;
    }
    let key = hmac::Key::new(hmac::HMAC_SHA256, secret.as_bytes());
    Some(hex(hmac::sign(
        &key,
        format!("hari-health:{nonce}").as_bytes(),
    )
    .as_ref()))
}

fn change_of(event: &str, payload: &Value) -> Option<Change> {
    let repo = payload["repository"]["full_name"].as_str()?.to_string();
    let subject = match event {
        "pull_request" | "pull_request_review" => &payload["pull_request"],
        "check_suite" => &payload["check_suite"],
        "workflow_run" => &payload["workflow_run"],
        _ => return None,
    };
    let numbers = match subject["number"].as_u64() {
        Some(number) => vec![number],
        None => subject["pull_requests"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|pr| pr["number"].as_u64())
            .take(20)
            .collect(),
    };
    Some(Change {
        repo,
        event: event.to_string(),
        numbers,
        git_ref: subject["head_branch"].as_str().map(str::to_string),
        run_id: (event == "workflow_run")
            .then(|| subject["id"].as_u64())
            .flatten(),
    })
}

/// Remembers a delivery; false when GitHub (or anyone) sent it before.
fn first_time(seen: &mut VecDeque<String>, delivery: &str) -> bool {
    if seen.iter().any(|known| known == delivery) {
        return false;
    }
    if seen.len() >= MAX_REMEMBERED {
        seen.pop_front();
    }
    seen.push_back(delivery.to_string());
    true
}

fn handle(app: &AppHandle, webhooks: &Webhooks, mut request: tiny_http::Request) {
    let url = request.url().to_string();
    let (path, query) = url.split_once('?').unwrap_or((&url, ""));
    if *request.method() == tiny_http::Method::Get && path == HEALTH_PATH {
        let secret = webhooks.lock().private.secret.clone();
        return match query
            .strip_prefix("n=")
            .and_then(|nonce| health_answer(&secret, nonce))
        {
            Some(answer) => respond(request, 200, &answer),
            None => respond(request, 404, "Not found"),
        };
    }
    if *request.method() != tiny_http::Method::Post || path != HOOK_PATH {
        return respond(request, 404, "Not found");
    }
    // Nothing is read from a caller that doesn't even claim to be signed.
    let Some(signature) = signature(header(&request, "X-Hub-Signature-256").as_deref()) else {
        return respond(request, 401, "Unsigned");
    };
    if request
        .body_length()
        .is_some_and(|length| length > MAX_BODY)
    {
        return respond(request, 413, "Too large");
    }
    let mut body = Vec::new();
    let read = request
        .as_reader()
        .take(MAX_BODY as u64 + 1)
        .read_to_end(&mut body);
    if read.is_err() || body.len() > MAX_BODY {
        return respond(request, 413, "Too large");
    }
    let secret = webhooks.lock().private.secret.clone();
    if !genuine(&secret, &body, &signature) {
        return respond(request, 401, "Wrong signature");
    }
    let event = header(&request, "X-GitHub-Event").unwrap_or_default();
    let delivery = header(&request, "X-GitHub-Delivery").unwrap_or_default();
    let payload: Value = serde_json::from_slice(&body).unwrap_or(Value::Null);
    let repo = payload["repository"]["full_name"]
        .as_str()
        .unwrap_or("")
        .to_ascii_lowercase();
    let fresh = {
        let mut inner = webhooks.lock();
        let managed = inner
            .config
            .repos
            .iter()
            .any(|known| known.repo.eq_ignore_ascii_case(&repo));
        if managed {
            inner.last_event.insert(repo, now_ms());
        }
        managed && !delivery.is_empty() && first_time(&mut inner.seen, &delivery)
    };
    // GitHub allows ten seconds; the looking up happens after this answer.
    respond(request, 202, "OK");
    if fresh {
        if let Some(change) = change_of(&event, &payload) {
            let _ = app.emit(EVENT, change);
        }
    }
}

/// `gh api`, with the body on standard input so the secret is never part of a
/// command line other programs can read.
fn gh_api(args: &[&str], body: Option<&Value>) -> Result<Value, String> {
    let program = crate::harness::resolve_gui_binary("gh")
        .ok_or_else(|| "GitHub CLI (`gh`) is not installed.".to_string())?;
    let mut cmd = Command::new(&program);
    cmd.current_dir(std::env::temp_dir())
        .arg("api")
        .args(args)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GH_PROMPT_DISABLED", "1")
        .env("GH_PAGER", "cat")
        .stdin(if body.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if body.is_some() {
        cmd.args(["--input", "-"]);
    }
    crate::harness::apply_gui_env(&mut cmd);
    crate::hide_window_console(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    if let (Some(body), Some(mut stdin)) = (body, child.stdin.take()) {
        stdin
            .write_all(body.to_string().as_bytes())
            .map_err(|e| e.to_string())?;
    }
    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        let message = String::from_utf8_lossy(&output.stderr);
        return Err(gh_problem(message.trim()));
    }
    if output.stdout.iter().all(u8::is_ascii_whitespace) {
        return Ok(Value::Null);
    }
    serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("GitHub sent something unexpected: {e}"))
}

const NOT_FOUND: &str = "GitHub says you can't manage webhooks there. You need to be an admin of the repository, and `gh` must be signed in with the `repo` permission.";

fn gh_problem(message: &str) -> String {
    if message.contains("HTTP 404") || message.contains("HTTP 403") {
        NOT_FOUND.into()
    } else if message.is_empty() {
        "GitHub did not answer".into()
    } else {
        message.chars().take(300).collect()
    }
}

/// The webhook this computer made earlier: same id, or the same address.
fn existing_hook(hooks: &Value, known_id: Option<u64>, url: &str) -> Option<u64> {
    let hooks = hooks.as_array()?;
    let id = |hook: &Value| hook["id"].as_u64();
    hooks
        .iter()
        .filter_map(id)
        .find(|found| Some(*found) == known_id)
        .or_else(|| {
            hooks
                .iter()
                .find(|hook| hook["config"]["url"].as_str() == Some(url))
                .and_then(id)
        })
}

fn add_repo(webhooks: &Webhooks, repo: &str) -> Result<(), String> {
    let _changing = webhooks.changing.lock().unwrap_or_else(|e| e.into_inner());
    if !valid_repo(repo) {
        return Err("Write the repository as owner/name".into());
    }
    let (private, known) = {
        let inner = webhooks.lock();
        if inner.server.is_none() {
            return Err("Switch webhooks on first".into());
        }
        if inner.private.host.is_empty() {
            return Err("Add your tunnel address first".into());
        }
        let known = inner
            .config
            .repos
            .iter()
            .find(|managed| managed.repo.eq_ignore_ascii_case(repo))
            .map(|managed| managed.hook_id);
        if known.is_none() && inner.config.repos.len() >= MAX_REPOS {
            return Err(format!("At most {MAX_REPOS} repositories can be connected"));
        }
        (inner.private.clone(), known)
    };
    let url = hook_url(&private.host);
    let hooks_path = format!("repos/{repo}/hooks");
    let hooks = gh_api(&[&format!("{hooks_path}?per_page=100")], None)?;
    let body = json!({
        "name": "web",
        "active": true,
        "events": HOOK_EVENTS,
        "config": { "url": url, "content_type": "json", "secret": private.secret, "insecure_ssl": "0" },
    });
    let saved = match existing_hook(&hooks, known, &url) {
        Some(id) => {
            let mut change = body.clone();
            if let Some(fields) = change.as_object_mut() {
                fields.remove("name");
            }
            gh_api(
                &[&format!("{hooks_path}/{id}"), "--method", "PATCH"],
                Some(&change),
            )?
        }
        None => gh_api(&[&hooks_path, "--method", "POST"], Some(&body))?,
    };
    let hook_id = saved["id"]
        .as_u64()
        .ok_or("GitHub did not confirm the webhook")?;
    let config = {
        let mut inner = webhooks.lock();
        inner
            .config
            .repos
            .retain(|managed| !managed.repo.eq_ignore_ascii_case(repo));
        inner.config.repos.push(ManagedRepo {
            repo: repo.to_string(),
            hook_id,
            address: fingerprint(&private.host),
        });
        inner.config.clone()
    };
    save(webhooks, &config)?;
    // A new webhook pings by itself, but possibly before the repository was in
    // the list above; an updated one doesn't. Asking again settles both.
    let _ = gh_api(
        &[&format!("{hooks_path}/{hook_id}/pings"), "--method", "POST"],
        None,
    );
    Ok(())
}

fn remove_repo(webhooks: &Webhooks, repo: &str) -> Result<(), String> {
    let _changing = webhooks.changing.lock().unwrap_or_else(|e| e.into_inner());
    let Some(managed) = webhooks
        .lock()
        .config
        .repos
        .iter()
        .find(|managed| managed.repo.eq_ignore_ascii_case(repo))
        .cloned()
    else {
        return Ok(());
    };
    let path = format!("repos/{}/hooks/{}", managed.repo, managed.hook_id);
    match gh_api(&[&path, "--method", "DELETE"], None) {
        Ok(_) => {}
        // Already deleted on GitHub, or no longer ours to delete: let go of it.
        Err(problem) if problem == NOT_FOUND => {}
        Err(problem) => return Err(problem),
    }
    let config = {
        let mut inner = webhooks.lock();
        inner
            .config
            .repos
            .retain(|other| !other.repo.eq_ignore_ascii_case(repo));
        inner.last_event.remove(&repo.to_ascii_lowercase());
        inner.config.clone()
    };
    save(webhooks, &config)
}

fn configure(
    app: &AppHandle,
    webhooks: &Webhooks,
    enabled: bool,
    port: u16,
    host: &str,
) -> Result<(), String> {
    let _changing = webhooks.changing.lock().unwrap_or_else(|e| e.into_inner());
    if port < 1024 {
        return Err("Choose a port from 1024 to 65535".into());
    }
    if !host.is_empty() && !valid_host(host) {
        return Err("Write the address like hooks.example.com".into());
    }
    let mut private = webhooks.lock().private.clone();
    if private.secret.is_empty() && (enabled || !host.is_empty()) {
        // An earlier secret still signs the webhooks already on GitHub, and the
        // address saved with it is still the user's.
        private = read_private(&webhooks.account)?;
        if private.secret.is_empty() {
            private.secret = format!(
                "{}{}",
                uuid::Uuid::new_v4().simple(),
                uuid::Uuid::new_v4().simple()
            );
        }
    }
    if !host.is_empty() {
        private.host = host.to_string();
    }
    let changed = {
        let inner = webhooks.lock();
        private.secret != inner.private.secret || private.host != inner.private.host
    };
    if changed {
        write_private(&webhooks.account, &private)?;
    }
    let config = {
        let mut inner = webhooks.lock();
        inner.private = private;
        inner.config.enabled = enabled;
        inner.config.port = port;
        inner.config.clone()
    };
    save(webhooks, &config)?;
    stop(webhooks);
    webhooks.lock().error = None;
    if enabled {
        if let Err(problem) = start(app, webhooks) {
            webhooks.lock().error = Some(problem);
        }
    }
    Ok(())
}

fn test_address(webhooks: &Webhooks) -> Result<(), String> {
    let private = {
        let inner = webhooks.lock();
        if inner.server.is_none() {
            return Err("Switch webhooks on first".into());
        }
        inner.private.clone()
    };
    if private.host.is_empty() {
        return Err("Add your tunnel address first".into());
    }
    let nonce = uuid::Uuid::new_v4().simple().to_string();
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(12))
        .redirects(0)
        .build();
    let url = format!("https://{}{HEALTH_PATH}?n={nonce}", private.host);
    let answer = match agent.get(&url).call() {
        Ok(response) if response.status() == 200 => {
            let mut text = String::new();
            response
                .into_reader()
                .take(256)
                .read_to_string(&mut text)
                .map_err(|_| "The address answered with something else".to_string())?;
            text
        }
        Ok(response) => return Err(address_problem(response.status())),
        Err(ureq::Error::Status(status, _)) => return Err(address_problem(status)),
        Err(ureq::Error::Transport(_)) => {
            return Err("Nothing answers at that address yet. Check the host name in Cloudflare; a new one can take a minute.".into())
        }
    };
    if health_answer(&private.secret, &nonce).as_deref() == Some(answer.trim()) {
        Ok(())
    } else {
        Err("That address leads to another program, not to this Hari".into())
    }
}

fn address_problem(status: u16) -> String {
    match status {
        301..=308 | 401 | 403 => "Something in front of the address blocks it, such as a Cloudflare Access login. Leave this host name without one.".into(),
        502 | 503 | 521..=530 => "The tunnel answers but can't reach Hari. Check that its service is http://localhost with the port shown here.".into(),
        404 => "The address leads somewhere else. Check that the host name points at http://localhost with the port shown here.".into(),
        other => format!("The address answered with an error ({other})"),
    }
}

#[tauri::command]
pub fn webhooks_status(webhooks: State<'_, Webhooks>) -> WebhooksStatus {
    webhooks.status()
}

async fn change(
    webhooks: Webhooks,
    work: impl FnOnce(&Webhooks) -> Result<(), String> + Send + 'static,
) -> Result<WebhooksStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        work(&webhooks)?;
        Ok(webhooks.status())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn webhooks_configure(
    app: AppHandle,
    webhooks: State<'_, Webhooks>,
    enabled: bool,
    port: u16,
    host: String,
) -> Result<WebhooksStatus, String> {
    change(webhooks.inner().clone(), move |webhooks| {
        configure(&app, webhooks, enabled, port, host.trim())
    })
    .await
}

#[tauri::command]
pub async fn webhooks_test(webhooks: State<'_, Webhooks>) -> Result<(), String> {
    change(webhooks.inner().clone(), test_address)
        .await
        .map(|_| ())
}

#[tauri::command]
pub async fn webhooks_add_repo(
    webhooks: State<'_, Webhooks>,
    repo: String,
) -> Result<WebhooksStatus, String> {
    change(webhooks.inner().clone(), move |webhooks| {
        add_repo(webhooks, repo.trim())
    })
    .await
}

#[tauri::command]
pub async fn webhooks_remove_repo(
    webhooks: State<'_, Webhooks>,
    repo: String,
) -> Result<WebhooksStatus, String> {
    change(webhooks.inner().clone(), move |webhooks| {
        remove_repo(webhooks, repo.trim())
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_what_the_secret_signed() {
        // The example from GitHub's documentation.
        let secret = "It's a Secret to Everybody";
        let body = b"Hello, World!";
        let good = "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17";
        let bytes = signature(Some(good)).unwrap();
        assert!(genuine(secret, body, &bytes));
        assert!(!genuine(secret, b"Hello, World?", &bytes));
        assert!(!genuine("other", body, &bytes));
        assert!(!genuine("", body, &bytes));
        assert!(signature(None).is_none());
        assert!(signature(Some("sha1=757107ea")).is_none());
        assert!(signature(Some(&good[..70])).is_none());
        assert!(signature(Some(&format!("sha256={}", "é".repeat(32)))).is_none());
    }

    #[test]
    fn health_answers_only_a_plain_nonce() {
        let nonce = "0123456789abcdef0123456789abcdef";
        let answer = health_answer("s", nonce).unwrap();
        assert_eq!(answer.len(), 64);
        assert_ne!(Some(answer), health_answer("t", nonce));
        assert!(health_answer("s", "{\"repository\":1}").is_none());
        assert!(health_answer("", nonce).is_none());
    }

    #[test]
    fn a_delivery_counts_once_and_memory_stays_small() {
        let mut seen = VecDeque::new();
        assert!(first_time(&mut seen, "a"));
        assert!(!first_time(&mut seen, "a"));
        for at in 0..500 {
            first_time(&mut seen, &at.to_string());
        }
        assert_eq!(seen.len(), MAX_REMEMBERED);
    }

    #[test]
    fn only_a_few_requests_run_at_once() {
        let count = Arc::new(AtomicUsize::new(0));
        let slots: Vec<_> = (0..MAX_IN_FLIGHT).map(|_| Slot::take(&count)).collect();
        assert!(slots.iter().all(Option::is_some));
        assert!(Slot::take(&count).is_none());
        drop(slots);
        assert!(Slot::take(&count).is_some());
    }

    #[test]
    fn passes_on_only_what_changed() {
        let run = change_of(
            "workflow_run",
            &json!({
                "repository": { "full_name": "a/b" }, "sender": { "login": "x" },
                "workflow_run": { "id": 7, "head_branch": "v1", "pull_requests": [{ "number": 3 }] }
            }),
        );
        assert_eq!(
            run,
            Some(Change {
                repo: "a/b".into(),
                event: "workflow_run".into(),
                numbers: vec![3],
                git_ref: Some("v1".into()),
                run_id: Some(7),
            })
        );
        let pr = json!({ "repository": { "full_name": "a/b" }, "pull_request": { "number": 9 } });
        assert_eq!(change_of("pull_request", &pr).unwrap().numbers, vec![9]);
        assert!(change_of("ping", &pr).is_none());
        assert!(change_of("pull_request", &Value::Null).is_none());
    }

    #[test]
    fn finds_its_own_webhook_and_no_other() {
        let hooks = json!([
            { "id": 1, "config": { "url": "https://ci.example.com" } },
            { "id": 2, "config": { "url": "https://h.example.com/hooks/github" } }
        ]);
        let url = "https://h.example.com/hooks/github";
        assert_eq!(existing_hook(&hooks, None, url), Some(2));
        assert_eq!(existing_hook(&hooks, Some(1), url), Some(1));
        assert_eq!(existing_hook(&hooks, Some(9), "https://new/hooks"), None);
        assert_eq!(existing_hook(&Value::Null, None, url), None);
    }

    #[test]
    fn reads_only_host_names() {
        assert!(valid_host("hari-harness.example.com"));
        for bad in [
            "localhost",
            "127.0.0.1",
            "a.b/c",
            "a..b",
            "-a.com",
            "a.com:80",
            "A.com",
            "",
        ] {
            assert!(!valid_host(bad), "{bad}");
        }
        assert_ne!(fingerprint("a.example.com"), fingerprint("b.example.com"));
    }

    #[test]
    fn answers_over_a_real_loopback_connection() {
        let server = tiny_http::Server::http(("127.0.0.1", 0)).unwrap();
        let port = server.server_addr().to_ip().unwrap().port();
        let client = std::thread::spawn(move || {
            let sent = ureq::post(&format!("http://127.0.0.1:{port}{HOOK_PATH}"))
                .set("X-Hub-Signature-256", "sha256=zz")
                .send_string("{}");
            match sent {
                Err(ureq::Error::Status(code, _)) => Some(code),
                _ => None,
            }
        });
        let request = server
            .recv_timeout(Duration::from_secs(10))
            .unwrap()
            .unwrap();
        assert!(signature(header(&request, "x-hub-signature-256").as_deref()).is_none());
        respond(request, 401, "Unsigned");
        assert_eq!(client.join().unwrap(), Some(401));
    }
}
