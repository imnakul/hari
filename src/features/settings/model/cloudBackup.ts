import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";

/** Fork (Hari, L-598): the encrypted backup to a private GitHub repository. */
export type CloudBackupStatus = {
  repo: string;
  time: string;
  enabled: boolean;
  hasPassword: boolean;
  lastBackup: number | null;
  lastBytes: number | null;
  lastError: string | null;
  notice: string | null;
  /** What is being done right now, in words. */
  step: string | null;
};

export type CloudBackupFile = { name: string; size: number; createdAt: string };

export const MIN_BACKUP_PASSWORD = 10;

/** What is wrong with a new password, or null. */
export function backupPasswordProblem(
  password: string,
  again: string,
): string | null {
  if ([...password].length < MIN_BACKUP_PASSWORD) {
    return `Use at least ${MIN_BACKUP_PASSWORD} characters.`;
  }
  return password === again ? null : "The two passwords are different.";
}

export function configureCloudBackup(
  settings: Pick<CloudBackupStatus, "repo" | "time" | "enabled">,
): Promise<CloudBackupStatus> {
  return invoke("cloud_backup_configure", settings);
}

export function setCloudBackupPassword(
  password: string,
): Promise<CloudBackupStatus> {
  return invoke("cloud_backup_set_password", { password });
}

export function backUpNow(): Promise<void> {
  return invoke("cloud_backup_now");
}

export function listCloudBackups(): Promise<CloudBackupFile[]> {
  return invoke("cloud_backup_list");
}

/** Hari restarts when this worked. */
export function restoreCloudBackup(
  name: string,
  password: string,
): Promise<void> {
  return invoke("cloud_backup_restore", { name, password: password || null });
}

export function useCloudBackupStatus(): {
  status: CloudBackupStatus | null;
  error: string | null;
  setStatus: (status: CloudBackupStatus) => void;
} {
  const [status, setStatus] = useState<CloudBackupStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => {
    invoke<CloudBackupStatus>("cloud_backup_status").then(
      (next) => {
        setStatus(next);
        setError(null);
      },
      (reason: unknown) => setError(String(reason)),
    );
  }, []);
  useEffect(() => {
    const unlisten = listen("cloud-backup-changed", refresh).catch(
      () => () => {},
    );
    refresh();
    return () => void unlisten.then((stop) => stop());
  }, [refresh]);
  return { status, error, setStatus };
}
