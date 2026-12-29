import { ask } from "@tauri-apps/plugin-dialog";
import { useEffect, useState, type ReactNode } from "react";
import { CloudUpload, LoaderCircle } from "../../../shared/ui/icons";
import { Toggle } from "../../../shared/ui/Toggle";
import { formatBytes } from "../../resources/model/resourceModel";
import {
  backupPasswordProblem,
  backUpNow,
  type CloudBackupFile,
  type CloudBackupStatus,
  configureCloudBackup,
  listCloudBackups,
  restoreCloudBackup,
  setCloudBackupPassword,
  useCloudBackupStatus,
} from "../model/cloudBackup";
import { Group, Row, SecondaryButton } from "./SettingsView";

const INPUT =
  "h-7 rounded-md border border-content/10 bg-content/5 px-2 text-[12px] text-content outline-none placeholder:text-content/35 focus:border-content/25";
const DAY_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function lastBackupText(status: CloudBackupStatus): string {
  if (status.lastBackup === null) return "Never backed up yet.";
  const size =
    status.lastBytes === null ? "" : ` · ${formatBytes(status.lastBytes)}`;
  return `Last backed up ${DAY_TIME.format(status.lastBackup)}${size}`;
}

/** Settings → Storage (fork, L-598): the encrypted backup on GitHub. */
export function BackupSettings(): ReactNode {
  const { status, error: loadError, setStatus } = useCloudBackupStatus();
  const [repo, setRepo] = useState("");
  const [time, setTime] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [files, setFiles] = useState<CloudBackupFile[] | null>(null);
  const [filePassword, setFilePassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => setRepo(status?.repo ?? ""), [status?.repo]);
  useEffect(() => setTime(status?.time ?? ""), [status?.time]);

  const run = async (work: () => Promise<void>): Promise<void> => {
    setSaving(true);
    setMessage(null);
    try {
      await work();
    } catch (reason) {
      setMessage(String(reason));
    } finally {
      setSaving(false);
    }
  };

  if (!status) {
    return (
      <Group id="cloud-backup" title="Backup to GitHub">
        <p role="status" className="px-4 py-3.5 text-[12px] text-content/60">
          {loadError ?? "Loading…"}
        </p>
      </Group>
    );
  }

  const configure = (
    change: Partial<Pick<CloudBackupStatus, "repo" | "time" | "enabled">>,
  ): Promise<void> =>
    run(async () => {
      const { repo: savedRepo, time: savedTime, enabled } = status;
      const next = { repo: savedRepo, time: savedTime, enabled, ...change };
      setStatus(await configureCloudBackup(next));
      if (change.repo !== undefined) setFiles(null);
    });

  const savePassword = (): Promise<void> =>
    run(async () => {
      const problem = backupPasswordProblem(password, again);
      if (problem) {
        setMessage(problem);
        return;
      }
      setStatus(await setCloudBackupPassword(password));
      setPassword("");
      setAgain("");
      setMessage("Password saved. Keep a copy of it somewhere safe.");
    });

  const restore = (file: CloudBackupFile): Promise<void> =>
    run(async () => {
      const day = DAY_TIME.format(new Date(file.createdAt));
      const sure = await ask(
        `Replace Hari's current data with the backup from ${day}? Today's data is backed up to GitHub first. Then Hari restarts, and anything still running stops.`,
        { title: "Restore this backup", kind: "warning" },
      );
      if (sure) await restoreCloudBackup(file.name, filePassword);
    });

  const busy = saving || status.step !== null;
  const ready = status.repo !== "" && status.hasPassword;
  const note = message ?? status.lastError ?? status.notice;

  return (
    <Group
      id="cloud-backup"
      title="Backup to GitHub"
      description="Chats, projects, settings, notes, prompts, Sakhas and whiteboards, in one file locked with your password. No copy stays on this PC, and the newest five are kept. Account sign-ins and attachments are not included."
    >
      <Row
        label="Private repository"
        description="Uses your GitHub CLI sign-in. A public repository is refused."
      >
        <input
          aria-label="Private repository"
          value={repo}
          onChange={(event) => setRepo(event.target.value)}
          placeholder="owner/name"
          spellCheck={false}
          className={`${INPUT} w-56`}
        />
        <SecondaryButton
          disabled={busy || !repo.trim() || repo.trim() === status.repo}
          onClick={() => void configure({ repo })}
        >
          Save
        </SecondaryButton>
      </Row>
      <Row
        label={status.hasPassword ? "Change password" : "Password"}
        description={
          status.hasPassword
            ? "A password is set. Backups made before a change still need the old one."
            : "Without it nobody can open a backup, you included. Hari can't recover it."
        }
      >
        <input
          type="password"
          aria-label="Backup password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Password"
          className={`${INPUT} w-36`}
        />
        <input
          type="password"
          aria-label="Backup password again"
          autoComplete="new-password"
          value={again}
          onChange={(event) => setAgain(event.target.value)}
          placeholder="Again"
          className={`${INPUT} w-36`}
        />
        <SecondaryButton
          disabled={busy || !password}
          onClick={() => void savePassword()}
        >
          Save
        </SecondaryButton>
      </Row>
      <Row
        label="Back up every day"
        description="A time missed while the computer was off runs at the next start."
      >
        <input
          type="time"
          aria-label="Backup time"
          value={time}
          disabled={busy}
          onChange={(event) => setTime(event.target.value)}
          onBlur={() => {
            if (!time) setTime(status.time);
            else if (time !== status.time) void configure({ time });
          }}
          className={`${INPUT} tabular-nums`}
        />
        <Toggle
          label="Back up every day"
          on={status.enabled}
          disabled={busy || (!ready && !status.enabled)}
          onChange={(enabled) =>
            void configure({ enabled, time: time || status.time })
          }
        />
      </Row>
      <Row label="Back up now" description={lastBackupText(status)}>
        <SecondaryButton
          disabled={busy || !ready}
          onClick={() => void run(backUpNow)}
        >
          {status.step ? (
            <LoaderCircle
              aria-hidden
              className="size-3.5 motion-safe:animate-spin"
            />
          ) : (
            <CloudUpload aria-hidden className="size-3.5" />
          )}
          {status.step ? `${status.step}…` : "Back up now"}
        </SecondaryButton>
      </Row>
      <Row
        label="Restore"
        description="Replaces the current data. Today's data is backed up first."
      >
        <SecondaryButton
          disabled={busy || !ready}
          onClick={() =>
            void run(async () => setFiles(await listCloudBackups()))
          }
        >
          {files ? "Refresh" : "Show backups"}
        </SecondaryButton>
      </Row>
      {files?.map((file) => (
        <Row
          key={file.name}
          label={DAY_TIME.format(new Date(file.createdAt))}
          description={formatBytes(file.size)}
        >
          <SecondaryButton disabled={busy} onClick={() => void restore(file)}>
            Restore
          </SecondaryButton>
        </Row>
      ))}
      {files?.length ? (
        <Row
          label="Older password"
          description="Only for a backup made before you changed the password."
        >
          <input
            type="password"
            aria-label="Password of the backup to restore"
            autoComplete="off"
            value={filePassword}
            onChange={(event) => setFilePassword(event.target.value)}
            className={`${INPUT} w-36`}
          />
        </Row>
      ) : null}
      {files?.length === 0 ? (
        <p className="px-4 py-3.5 text-[12px] text-content/60">
          No backups in this repository yet.
        </p>
      ) : null}
      {note ? (
        <p
          role="status"
          className="border-t border-content/5 px-4 py-3 text-[12px] text-content/60"
        >
          {note}
        </p>
      ) : null}
    </Group>
  );
}
