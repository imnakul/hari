import type { Block } from "../../sessions/model/session";
import { followId, isRepo, type FollowTarget } from "./followItem";

const PR_URL = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/;
const RUN_URL = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/(\d+)/;
const PUSHED_TO = /^To (?:https:\/\/(?:[^@\s/]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([\w.-]+\/[\w.-]+?)(?:\.git)?\/?\s*$/;
const NEW_TAG = /^\s*\*\s+\[new tag\]\s+(\S+)\s+->\s+(\S+)/;

/**
 * Pull requests opened and tags pushed by commands of the last turn. Reads the
 * commands' own output, so a file that only mentions `git push` never counts.
 */
export function detectFollows(blocks: readonly Block[]): FollowTarget[] {
  const found = new Map<string, FollowTarget>();
  const add = (target: FollowTarget): void => {
    if (isRepo(target.repo)) found.set(followId(target), target);
  };
  for (let at = blocks.length - 1; at >= 0; at -= 1) {
    const block = blocks[at]!;
    if (block.role === "user") break;
    const tool = block.tool;
    if (!tool || tool.kind !== "execute" || tool.status === "failed") continue;
    const command = tool.title ?? "";
    const output = tool.detail ?? "";
    if (/\bgh\s+pr\s+create\b/.test(command)) {
      const pr = PR_URL.exec(output);
      if (pr) add({ kind: "pr", repo: pr[1]!, number: Number(pr[2]) });
    }
    if (!/\bgit\b/.test(command) && !/\bpush\b/.test(command)) continue;
    let repo: string | null = null;
    for (const line of output.split(/\r?\n/)) {
      const to = PUSHED_TO.exec(line);
      if (to) {
        repo = to[1]!;
        continue;
      }
      const tag = NEW_TAG.exec(line);
      if (repo && tag) add({ kind: "build", repo, tag: tag[2]! });
    }
  }
  return [...found.values()].reverse();
}

/** What the user typed or pasted: a link, or a pull request number of this repo. */
export function parseFollowInput(text: string, repo: string | null): FollowTarget | null {
  const value = text.trim();
  const pr = PR_URL.exec(value);
  if (pr) return { kind: "pr", repo: pr[1]!, number: Number(pr[2]) };
  const run = RUN_URL.exec(value);
  if (run) return { kind: "build", repo: run[1]!, runId: Number(run[2]) };
  const number = /^#?(\d{1,7})$/.exec(value);
  if (number && repo) return { kind: "pr", repo, number: Number(number[1]) };
  // A tag such as `v1.4.0`: letters or digits with a version number inside.
  if (repo && /^[\w./+-]{1,100}$/.test(value) && /\d+\.\d+/.test(value))
    return { kind: "build", repo, tag: value };
  return null;
}
