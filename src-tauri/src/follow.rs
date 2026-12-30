//! Fork (L-589): the state of a pull request or build the user follows, read
//! with the `gh` they already signed in to. No AI is involved.
use crate::fs::{
    expand_home, gh_checked, git_github_repo_for, github_check_state, GitHubPrCheck, GitHubPrChecks,
};
use crate::nested_repos::child_repos;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FollowTarget {
    kind: String,
    repo: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    number: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    tag: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    run_id: Option<u64>,
}

#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FollowStatus {
    title: String,
    url: String,
    state: &'static str,
    passed: u32,
    failed: u32,
    running: u32,
    draft: bool,
    review: Option<&'static str>,
    failed_names: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FollowCandidate {
    target: FollowTarget,
    title: String,
    url: String,
    draft: bool,
    branch: String,
    /// The listed pull request a build belongs to.
    pr: Option<u64>,
    /// A build that is over: the Follow list leaves it out, Auto reads it.
    ended: bool,
}

/// The newest numbers of a repository; Auto follows what is above them.
#[derive(Debug, PartialEq, Serialize)]
pub struct Latest {
    repo: String,
    pr: u64,
    /// `None` when the builds could not be listed.
    run: Option<u64>,
}

#[derive(Serialize)]
pub struct FollowCandidates {
    repo: String,
    items: Vec<FollowCandidate>,
    latest: Vec<Latest>,
}

/// `owner/name`, with nothing `gh` could read as an option or another path.
pub(crate) fn valid_repo(repo: &str) -> bool {
    let part = |value: &str| {
        !value.is_empty()
            && value.len() <= 100
            && !value.starts_with(['-', '.'])
            && value
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
    };
    repo.split_once('/')
        .is_some_and(|(owner, name)| part(owner) && part(name))
}

fn valid_tag(tag: &str) -> bool {
    !tag.is_empty()
        && tag.len() <= 200
        && !tag.starts_with('-')
        && !tag.chars().any(|c| c.is_whitespace() || c.is_control())
}

fn text(value: &Value, key: &str) -> String {
    value[key].as_str().unwrap_or("").to_string()
}

/// Counts one result; `cancelled_fails` because a cancelled build is news, while
/// a cancelled check on a pull request usually means a newer push replaced it.
fn count(status: &mut FollowStatus, state: &str, name: String, cancelled_fails: bool) {
    match state {
        "pass" => status.passed += 1,
        "pending" => status.running += 1,
        "fail" => {
            status.failed += 1;
            status.failed_names.push(name);
        }
        "cancel" if cancelled_fails => {
            status.failed += 1;
            status.failed_names.push(format!("{name} (cancelled)"));
        }
        _ => {}
    }
}

fn pr_status(view: &Value) -> FollowStatus {
    let mut status = FollowStatus {
        title: text(view, "title"),
        url: text(view, "url"),
        state: match view["state"].as_str().unwrap_or("") {
            "MERGED" => "merged",
            "CLOSED" => "closed",
            _ => "open",
        },
        draft: view["isDraft"].as_bool().unwrap_or(false),
        review: match view["reviewDecision"].as_str().unwrap_or("") {
            "APPROVED" => Some("approved"),
            "CHANGES_REQUESTED" => Some("changes"),
            _ => None,
        },
        ..FollowStatus::default()
    };
    for check in view["statusCheckRollup"].as_array().into_iter().flatten() {
        // Actions reports a CheckRun; older services report a StatusContext.
        let state = if check["context"].is_string() {
            github_check_state("", &text(check, "state"))
        } else {
            github_check_state(&text(check, "status"), &text(check, "conclusion"))
        };
        let name = check["name"]
            .as_str()
            .or_else(|| check["context"].as_str())
            .unwrap_or("check")
            .to_string();
        count(&mut status, &state, name, false);
    }
    status
}

/// One tag can start several workflows; the build is over when all of them are.
fn build_status(runs: &[Value]) -> FollowStatus {
    let Some(first) = runs.first() else {
        return FollowStatus {
            state: "missing",
            ..FollowStatus::default()
        };
    };
    let mut status = FollowStatus {
        title: text(first, "workflowName"),
        url: text(first, "url"),
        ..FollowStatus::default()
    };
    for run in runs {
        let state = github_check_state(&text(run, "status"), &text(run, "conclusion"));
        count(&mut status, &state, text(run, "workflowName"), true);
    }
    status.state = if status.running > 0 {
        "running"
    } else {
        "completed"
    };
    status
}

fn parse(json: &str) -> Result<Value, String> {
    serde_json::from_str(json).map_err(|e| format!("GitHub sent something unexpected: {e}"))
}

const RUN_FIELDS: &str = "databaseId,status,conclusion,displayTitle,workflowName,url";

fn status_of(target: &FollowTarget) -> Result<FollowStatus, String> {
    if !valid_repo(&target.repo) {
        return Err("That is not a GitHub repository".into());
    }
    // `--repo` names the repository, so any folder does.
    let root = std::env::temp_dir();
    let repo = target.repo.as_str();
    match (
        target.kind.as_str(),
        target.number,
        &target.tag,
        target.run_id,
    ) {
        ("pr", Some(number), _, _) => {
            let json = gh_checked(
                &root,
                &[
                    "pr",
                    "view",
                    &number.to_string(),
                    "--repo",
                    repo,
                    "--json",
                    "title,url,state,isDraft,reviewDecision,statusCheckRollup",
                ],
            )?;
            Ok(pr_status(&parse(&json)?))
        }
        ("build", _, Some(tag), _) => {
            if !valid_tag(tag) {
                return Err("That tag name can't be followed".into());
            }
            let json = gh_checked(
                &root,
                &[
                    "run", "list", "--repo", repo, "--branch", tag, "--limit", "10", "--json",
                    RUN_FIELDS,
                ],
            )?;
            let runs = parse(&json)?;
            Ok(build_status(runs.as_array().map_or(&[], Vec::as_slice)))
        }
        ("build", _, None, Some(id)) => {
            let json = gh_checked(
                &root,
                &[
                    "run",
                    "view",
                    &id.to_string(),
                    "--repo",
                    repo,
                    "--json",
                    RUN_FIELDS,
                ],
            )?;
            Ok(build_status(&[parse(&json)?]))
        }
        _ => Err("Nothing to follow was given".into()),
    }
}

/// Jobs of one run, in the shape the pull request checks list shows.
fn jobs_of(run: &Value) -> Vec<GitHubPrCheck> {
    // GitHub gives a job that has not ended the year 1.
    let time = |job: &Value, key: &str| {
        Some(text(job, key)).filter(|at| !at.is_empty() && !at.starts_with("0001"))
    };
    run["jobs"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|job| GitHubPrCheck {
            name: text(job, "name"),
            workflow: text(run, "workflowName"),
            state: github_check_state(&text(job, "status"), &text(job, "conclusion")),
            url: Some(text(job, "url")).filter(|url| !url.is_empty()),
            started_at: time(job, "startedAt"),
            completed_at: time(job, "completedAt"),
        })
        .collect()
}

/// The jobs of a followed build; for a tag, those of every workflow it started.
fn build_jobs(target: &FollowTarget) -> Result<GitHubPrChecks, String> {
    if target.kind != "build" || !valid_repo(&target.repo) {
        return Err("That is not a build on GitHub".into());
    }
    let root = std::env::temp_dir();
    let repo = target.repo.as_str();
    let ids: Vec<u64> = match (&target.tag, target.run_id) {
        (Some(tag), _) if valid_tag(tag) => {
            let json = gh_checked(
                &root,
                &[
                    "run",
                    "list",
                    "--repo",
                    repo,
                    "--branch",
                    tag,
                    "--limit",
                    "10",
                    "--json",
                    "databaseId",
                ],
            )?;
            parse(&json)?
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|run| run["databaseId"].as_u64())
                .collect()
        }
        (None, Some(id)) => vec![id],
        _ => return Err("That build can't be opened".into()),
    };
    let runs = std::thread::scope(|scope| {
        let views: Vec<_> = ids
            .iter()
            .map(|id| {
                let root = &root;
                scope.spawn(move || {
                    let id = id.to_string();
                    gh_checked(
                        root,
                        &[
                            "run",
                            "view",
                            &id,
                            "--repo",
                            repo,
                            "--json",
                            "headSha,workflowName,jobs",
                        ],
                    )
                    .and_then(|json| parse(&json))
                })
            })
            .collect();
        views
            .into_iter()
            .map(|view| {
                view.join()
                    .unwrap_or_else(|_| Err("Could not read the build".into()))
            })
            .collect::<Result<Vec<Value>, String>>()
    })?;
    Ok(GitHubPrChecks {
        head_oid: runs
            .first()
            .map(|run| text(run, "headSha"))
            .unwrap_or_default(),
        checks: runs.iter().flat_map(jobs_of).collect(),
    })
}

/// Repositories inside the project folder that are asked besides its own.
/// Each one costs three `gh` calls, so a folder of many checkouts stays quick.
const MAX_INNER_REPOS: usize = 6;

/// The project's own repository and those directly inside its folder: the app
/// can live in an inner one, with the project folder tracked separately.
fn candidates_for(root: &Path) -> Result<FollowCandidates, String> {
    let mut folders = vec![root.to_path_buf()];
    folders.extend(
        child_repos(root)
            .into_iter()
            .take(MAX_INNER_REPOS)
            .map(|repo| PathBuf::from(repo.path)),
    );
    let names = all(&folders, |folder| git_github_repo_for(folder));
    let mut problem = String::from("This project has no GitHub repository");
    let mut repos: Vec<String> = Vec::new();
    for (at, name) in names.into_iter().enumerate() {
        match name {
            Ok(name) if valid_repo(&name) => {
                if !repos.iter().any(|known| known.eq_ignore_ascii_case(&name)) {
                    repos.push(name);
                }
            }
            Err(error) if at == 0 => problem = error,
            _ => {}
        }
    }
    let mut items = Vec::new();
    let mut latest = Vec::new();
    for found in all(&repos, |repo| candidates_in(repo)) {
        match found {
            Ok((found, newest)) => {
                items.extend(found);
                latest.push(newest);
            }
            Err(error) => problem = error,
        }
    }
    if latest.is_empty() {
        return Err(problem);
    }
    Ok(FollowCandidates {
        repo: repos.swap_remove(0),
        items,
        latest,
    })
}

/// Runs `work` on every entry at the same time; answers keep their order.
fn all<T: Sync, R: Send>(
    entries: &[T],
    work: impl Fn(&T) -> Result<R, String> + Sync,
) -> Vec<Result<R, String>> {
    std::thread::scope(|scope| {
        let work = &work;
        let started: Vec<_> = entries
            .iter()
            .map(|entry| scope.spawn(move || work(entry)))
            .collect();
        started
            .into_iter()
            .map(|one| {
                one.join()
                    .unwrap_or_else(|_| Err("Could not ask GitHub".into()))
            })
            .collect()
    })
}

fn candidates_in(repo: &str) -> Result<(Vec<FollowCandidate>, Latest), String> {
    let root = std::env::temp_dir();
    let root = root.as_path();
    let (prs, runs) = std::thread::scope(|scope| {
        let prs = scope.spawn(|| {
            gh_checked(
                root,
                &[
                    "pr",
                    "list",
                    "--repo",
                    repo,
                    "--limit",
                    "10",
                    "--json",
                    "number,title,url,isDraft,headRefName,isCrossRepository",
                ],
            )
        });
        let runs = gh_checked(
            root,
            &[
                "run",
                "list",
                "--repo",
                repo,
                "--limit",
                "15",
                "--json",
                "databaseId,status,displayTitle,workflowName,url,event,headBranch",
            ],
        );
        (
            prs.join().unwrap_or_else(|_| Err("Could not list".into())),
            runs,
        )
    });
    // A repository with Actions switched off has pull requests all the same.
    let runs = runs.and_then(|json| parse(&json)).unwrap_or(Value::Null);
    Ok(listed(repo, &parse(&prs?)?, &runs))
}

/// The pull request whose checks a build is part of. A fork's branch can have
/// the name of one here, so its pull request only counts for its own builds.
fn pr_of(run: &Value, prs: &[Value]) -> Option<u64> {
    let branch = text(run, "headBranch");
    let for_pr = text(run, "event").starts_with("pull_request");
    prs.iter()
        .find(|pr| {
            !branch.is_empty()
                && text(pr, "headRefName") == branch
                && (for_pr || pr["isCrossRepository"].as_bool() != Some(true))
        })
        .and_then(|pr| pr["number"].as_u64())
}

fn listed(repo: &str, prs: &Value, runs: &Value) -> (Vec<FollowCandidate>, Latest) {
    let prs = prs.as_array().map(Vec::as_slice).unwrap_or_default();
    let highest = |rows: &[Value], name: &str| {
        rows.iter()
            .filter_map(|row| row[name].as_u64())
            .max()
            .unwrap_or(0)
    };
    let latest = Latest {
        repo: repo.into(),
        pr: highest(prs, "number"),
        run: runs.as_array().map(|runs| highest(runs, "databaseId")),
    };
    let mut items = Vec::new();
    for pr in prs {
        if let Some(number) = pr["number"].as_u64() {
            items.push(FollowCandidate {
                target: FollowTarget {
                    kind: "pr".into(),
                    repo: repo.into(),
                    number: Some(number),
                    tag: None,
                    run_id: None,
                },
                title: text(pr, "title"),
                url: text(pr, "url"),
                draft: pr["isDraft"].as_bool().unwrap_or(false),
                branch: text(pr, "headRefName"),
                pr: None,
                ended: false,
            });
        }
    }
    for run in runs.as_array().into_iter().flatten() {
        if let Some(id) = run["databaseId"].as_u64() {
            items.push(FollowCandidate {
                target: FollowTarget {
                    kind: "build".into(),
                    repo: repo.into(),
                    number: None,
                    tag: None,
                    run_id: Some(id),
                },
                title: format!(
                    "{}: {}",
                    text(run, "workflowName"),
                    text(run, "displayTitle")
                ),
                url: text(run, "url"),
                draft: false,
                branch: text(run, "headBranch"),
                pr: pr_of(run, prs),
                ended: text(run, "status").eq_ignore_ascii_case("completed"),
            });
        }
    }
    (items, latest)
}

#[tauri::command]
pub async fn follow_status(target: FollowTarget) -> Result<FollowStatus, String> {
    tauri::async_runtime::spawn_blocking(move || status_of(&target))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn follow_build_jobs(target: FollowTarget) -> Result<GitHubPrChecks, String> {
    tauri::async_runtime::spawn_blocking(move || build_jobs(&target))
        .await
        .map_err(|e| e.to_string())?
}

/// Open pull requests and running builds of the project, for the Follow list.
#[tauri::command]
pub async fn follow_candidates(cwd: String) -> Result<FollowCandidates, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root: PathBuf = expand_home(&cwd);
        candidates_for(&root)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn repo_and_tag_names_cannot_become_options() {
        assert!(valid_repo("imnakul/hari---x.y_z"));
        for bad in [
            "", "a", "a/", "/b", "-a/b", "a/-b", "a/b/c", "a/b c", "a/../b", "a/..",
        ] {
            assert!(!valid_repo(bad), "{bad}");
        }
        assert!(valid_tag("hari-v0.16.2-local15"));
        assert!(!valid_tag("--web"));
        assert!(!valid_tag("a b"));
    }

    #[test]
    fn a_pull_request_counts_both_kinds_of_checks() {
        let status = pr_status(&json!({
            "title": "Fix", "url": "u", "state": "OPEN", "reviewDecision": "CHANGES_REQUESTED",
            "statusCheckRollup": [
                { "name": "test", "status": "COMPLETED", "conclusion": "SUCCESS" },
                { "name": "lint", "status": "IN_PROGRESS", "conclusion": "" },
                { "name": "old", "status": "COMPLETED", "conclusion": "CANCELLED" },
                { "name": "skip", "status": "COMPLETED", "conclusion": "SKIPPED" },
                { "context": "vercel", "state": "FAILURE" }
            ]
        }));
        assert_eq!((status.passed, status.failed, status.running), (1, 1, 1));
        assert_eq!(status.failed_names, vec!["vercel"]);
        assert_eq!((status.state, status.review), ("open", Some("changes")));
        assert_eq!(pr_status(&json!({ "state": "MERGED" })).state, "merged");
        assert!(!status.draft);
        assert!(pr_status(&json!({ "state": "OPEN", "isDraft": true })).draft);
    }

    #[test]
    fn a_build_lists_its_jobs_like_checks() {
        let jobs = jobs_of(&json!({
            "workflowName": "Release",
            "jobs": [
                { "name": "windows", "status": "completed", "conclusion": "success",
                  "startedAt": "2030-01-01T10:00:00Z", "completedAt": "2030-01-01T10:05:00Z",
                  "url": "https://github.com/a/b/actions/runs/1/job/2" },
                { "name": "android", "status": "in_progress", "conclusion": "",
                  "startedAt": "2030-01-01T10:00:00Z", "completedAt": "0001-01-01T00:00:00Z" }
            ]
        }));
        assert_eq!(
            (jobs[0].state.as_str(), jobs[1].state.as_str()),
            ("pass", "pending")
        );
        assert_eq!(jobs[0].workflow, "Release");
        assert!(jobs[0].url.is_some() && jobs[0].completed_at.is_some());
        assert!(jobs[1].url.is_none() && jobs[1].completed_at.is_none());
    }

    #[test]
    fn only_a_build_has_jobs_to_open() {
        let target = |kind: &str, repo: &str, tag: Option<&str>| FollowTarget {
            kind: kind.into(),
            repo: repo.into(),
            number: Some(1),
            tag: tag.map(Into::into),
            run_id: None,
        };
        assert!(build_jobs(&target("pr", "a/b", None)).is_err());
        assert!(build_jobs(&target("build", "a", Some("v1"))).is_err());
        assert!(build_jobs(&target("build", "a/b", Some("--web"))).is_err());
        assert!(build_jobs(&target("build", "a/b", None)).is_err());
    }

    #[test]
    fn the_list_knows_the_newest_numbers_and_whose_build_it_is() {
        let prs = json!([
            { "number": 9, "headRefName": "main", "isCrossRepository": true },
            { "number": 7, "headRefName": "search", "isCrossRepository": false }
        ]);
        let run = |id: u64, event: &str, branch: &str, status: &str| json!({ "databaseId": id, "event": event, "headBranch": branch, "status": status });
        let runs = json!([
            run(50, "push", "main", "in_progress"),
            run(49, "pull_request", "main", "queued"),
            run(48, "push", "search", "completed"),
        ]);
        let (items, latest) = listed("a/b", &prs, &runs);
        assert_eq!((latest.pr, latest.run), (9, Some(50)));
        let builds: Vec<_> = items[2..]
            .iter()
            .map(|item| (item.pr, item.ended))
            .collect();
        assert_eq!(
            builds,
            vec![(None, false), (Some(9), false), (Some(7), true)]
        );
        // Builds that could not be listed are not the same as none.
        assert_eq!(listed("a/b", &prs, &Value::Null).1.run, None);
        assert_eq!(listed("a/b", &json!([]), &json!([])).1.run, Some(0));
    }

    #[test]
    fn asking_several_repositories_keeps_their_order() {
        let answers = all(&[3u32, 0, 1], |n| {
            if *n == 0 {
                Err("no".to_string())
            } else {
                Ok(n * 2)
            }
        });
        assert_eq!(answers, vec![Ok(6), Err("no".to_string()), Ok(2)]);
    }

    #[test]
    fn a_build_ends_when_every_workflow_has() {
        let run = |status: &str, conclusion: &str| json!({ "workflowName": "Release", "url": "u", "status": status, "conclusion": conclusion });
        assert_eq!(build_status(&[]).state, "missing");
        let going = build_status(&[run("completed", "success"), run("in_progress", "")]);
        assert_eq!(
            (going.state, going.passed, going.running),
            ("running", 1, 1)
        );
        let over = build_status(&[run("completed", "cancelled")]);
        assert_eq!((over.state, over.failed), ("completed", 1));
        assert_eq!(over.failed_names, vec!["Release (cancelled)"]);
    }
}
