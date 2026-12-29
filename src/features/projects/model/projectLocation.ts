import {
  resolveProjectLocation,
  type ProjectLocation,
} from "../../../platform/tauri/fs";
import { pathKey } from "../../../shared/lib/paths";
import {
  isLocalProject,
  normalizeProjectPath,
  restoreProjects,
  sameProjectPath,
} from "./recents";

const KEY = "hari.projectLocations";
const RESTORED_KEY = "hari.droppedProjectsRestored.v1";

type StoredProjectLocation = {
  path: string;
  identity: string;
};

export type ProjectLocationSync = ProjectLocation & {
  moved: boolean;
};

function read(): Record<string, StoredProjectLocation> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const locations: Record<string, StoredProjectLocation> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== "object") continue;
      const candidate = value as Partial<StoredProjectLocation>;
      if (
        typeof candidate.path !== "string" ||
        !candidate.path ||
        typeof candidate.identity !== "string" ||
        !candidate.identity
      ) {
        continue;
      }
      locations[key] = {
        path: normalizeProjectPath(candidate.path),
        identity: candidate.identity,
      };
    }
    return locations;
  } catch {
    return {};
  }
}

function write(locations: Record<string, StoredProjectLocation>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(locations));
  } catch {
    // private mode / quota
  }
}

function remember(
  locations: Record<string, StoredProjectLocation>,
  location: ProjectLocation,
) {
  const path = normalizeProjectPath(location.path);
  locations[pathKey(path)] = { path, identity: location.identity };
  write(locations);
}

/** Capture an identity without searching for a moved folder. */
export async function rememberProjectLocation(path: string): Promise<void> {
  const normalized = normalizeProjectPath(path);
  if (!isLocalProject(normalized)) return;
  const location = await resolveProjectLocation(normalized);
  if (!location) return;
  remember(read(), location);
}

/** Resolve a missing project among its former siblings and persist the result. */
export async function synchronizeProjectLocation(
  path: string,
): Promise<ProjectLocationSync | null> {
  const normalized = normalizeProjectPath(path);
  if (!isLocalProject(normalized)) {
    return { path: normalized, identity: "", moved: false };
  }
  const locations = read();
  const oldKey = pathKey(normalized);
  const location = await resolveProjectLocation(
    normalized,
    locations[oldKey]?.identity,
  );
  if (!location) return null;

  const resolved = normalizeProjectPath(location.path);
  const moved = !sameProjectPath(normalized, resolved);
  if (moved) delete locations[oldKey];
  remember(locations, { ...location, path: resolved });
  return { ...location, path: resolved, moved };
}

/**
 * Fork (L-597): the project list used to keep 20 and drop the oldest. Delete
 * clears a project's location and Archive lists it, so a location with neither
 * is a project the limit dropped. Runs once.
 */
export function restoreDroppedProjects(): number {
  try {
    if (localStorage.getItem(RESTORED_KEY)) return 0;
    const count = restoreProjects(Object.values(read()).map((item) => item.path));
    localStorage.setItem(RESTORED_KEY, "1");
    return count;
  } catch {
    return 0;
  }
}

export function forgetProjectLocation(path: string): void {
  const locations = read();
  const key = pathKey(normalizeProjectPath(path));
  if (!(key in locations)) return;
  delete locations[key];
  write(locations);
}
