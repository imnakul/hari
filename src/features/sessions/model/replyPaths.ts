import { invoke } from "@tauri-apps/api/core";
import { openPathWithDefaultApp, revealPath, statFiles } from "../../../platform/tauri/fs";
import { IS_WIN } from "../../../platform/tauri/platform";
import {
  isEqualOrInside,
  isExtensionlessFileName,
  joinPath,
  resolveWorkspaceFileReference,
} from "../../../shared/lib/paths";

/*
 * Fork (L-586): the folders a reply names. A folder path is a link that opens
 * the folder, and a file named on its own is also looked for in those folders,
 * because agents write "they're in <folder>" once and then list bare names.
 */

/** Folders looked in for one file; a reply rarely names more. */
const MAX_FOLDERS = 8;
const MAX_PATH_CHARS = 400;
/** Files this window has placed, so a reply scrolled back in shows at once. */
const MAX_LOCATED = 300;
const REMOTE_ROOT = "remote://";
/** Roots that make `/x/y` a real path rather than a web route like `/api/users`. */
const POSIX_ROOT = /^\/(?:Users|home|root|tmp|var|opt|etc|mnt|media|srv|usr|private|Volumes)(?:\/|$)/;
const DRIVE_ROOT = /^[A-Za-z]:[\\/]/;

function isAbsolute(value: string): boolean {
  return DRIVE_ROOT.test(value) || (!IS_WIN && POSIX_ROOT.test(value)) || /^~[\\/]/.test(value);
}

function lastSegment(value: string): string {
  return value.split(/[\\/]/).filter(Boolean).pop() ?? "";
}

function namesFile(value: string): boolean {
  if (/[\\/]$/.test(value)) return false;
  const name = lastSegment(value.replace(/(?::\d+(?::\d+)?|#L\d+(?:-L\d+)?)$/, ""));
  return isExtensionlessFileName(name) || /[^.]\.[A-Za-z][A-Za-z0-9+-]{0,11}$/.test(name);
}

function isPathText(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= MAX_PATH_CHARS &&
    !/[<>"|?*\r\n`]/.test(value) &&
    // `C:\tools\run -v` is a command, not a folder.
    !/\s[-/&;]/.test(value)
  );
}

function withoutTrailingSlash(value: string): string {
  const trimmed = value.replace(/[\\/]+$/, "");
  return /^[A-Za-z]:$/.test(trimmed) ? `${trimmed}/` : trimmed || "/";
}

/** The folder on this computer that inline code names in full, if it names one. */
export function localFolderPath(text: string, cwd?: string): string | undefined {
  const value = text.trim();
  if (cwd?.startsWith(REMOTE_ROOT)) return undefined;
  if (!isPathText(value) || !isAbsolute(value) || namesFile(value)) return undefined;
  const path = resolveWorkspaceFileReference(value, cwd)?.path;
  return path ? withoutTrailingSlash(path) : undefined;
}

let lastFolders: { text: string; cwd?: string; folders: string[] } | null = null;

/** Folders the reply names, in order, then the folders of files it names in full. */
export function replyFolders(text: string, cwd?: string): string[] {
  // Every file name in one reply asks for the same list.
  if (lastFolders?.text === text && lastFolders.cwd === cwd) return lastFolders.folders;
  const folders = findFolders(text, cwd);
  lastFolders = { text, cwd, folders };
  return folders;
}

function findFolders(text: string, cwd?: string): string[] {
  const named: string[] = [];
  const parents: string[] = [];
  const add = (raw: string) => {
    const value = raw.trim();
    if (!isPathText(value)) return;
    const absolute = isAbsolute(value);
    // A relative folder counts only when written as one: `docs/shots/`.
    if (!absolute && !/[^\\/][\\/]$/.test(value)) return;
    const path = resolveWorkspaceFileReference(value, cwd)?.path;
    if (!path) return;
    if (namesFile(value)) parents.push(withoutTrailingSlash(path.replace(/[^\\/]*$/, "")));
    else named.push(withoutTrailingSlash(path));
  };
  for (const match of text.matchAll(/`([^`\n]+)`/g)) add(match[1]!);
  const prose = text.replace(/`[^`\n]*`/g, " ");
  for (const match of prose.matchAll(/(?:^|[\s(*"'])((?:[A-Za-z]:[\\/]|~[\\/]|\/)[^\s`"'<>|*?()]+)/g))
    add(match[1]!.replace(/[.,;:]+$/, ""));
  return [...new Set([...named, ...parents])].slice(0, MAX_FOLDERS);
}

/**
 * Where else a file the reply names could be: `path` is where its name points
 * inside the project. Empty for a path outside the project, which says exactly
 * where it is.
 */
export function replyFileCandidates(path: string, cwd: string | undefined, text: string): string[] {
  if (!cwd || cwd === "~" || cwd.startsWith(REMOTE_ROOT) || !isEqualOrInside(path, cwd)) return [];
  const base = cwd.replace(/\\/g, "/").replace(/\/+$/, "");
  const relative = path.replace(/\\/g, "/").slice(base.length + 1);
  // `../` or the project itself names nothing to look for elsewhere.
  if (!relative || relative.split("/").includes("..")) return [];
  return replyFolders(text, cwd)
    .map((folder) => joinPath(folder, relative))
    .filter((candidate) => candidate !== path);
}

const located = new Map<string, string>();
const locatedKey = (path: string, candidates: readonly string[]): string => [path, ...candidates].join("\n");

/** Where the file was last found, if this window has looked before. */
export function knownReplyFile(path: string, candidates: readonly string[]): string | null {
  return located.get(locatedKey(path, candidates)) ?? null;
}

/** The first place the file exists, its own path first; null when it is nowhere. */
export async function locateReplyFile(
  path: string,
  candidates: readonly string[],
): Promise<string | null> {
  const paths = [path, ...candidates];
  const stats = await statFiles(paths).catch(() => []);
  const present = new Set(stats.filter((stat) => stat.mtimeMs !== null).map((stat) => stat.path));
  const found = paths.find((candidate) => present.has(candidate)) ?? null;
  const key = locatedKey(path, candidates);
  located.delete(key);
  if (found) {
    located.set(key, found);
    if (located.size > MAX_LOCATED) located.delete(located.keys().next().value!);
  }
  return found;
}

/** Opens the folder. Anything that turns out to be a file is only shown in its folder, never run. */
export async function openReplyFolder(path: string): Promise<void> {
  const native = /^[A-Za-z]:\//.test(path) ? path.replace(/\//g, "\\") : path;
  const [info] = await invoke<{ isDir: boolean }[]>("inspect_paths", { paths: [native] });
  if (info?.isDir) return openPathWithDefaultApp(native);
  return revealPath(native);
}
