// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CloudBackupStatus } from "../model/cloudBackup";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), ask: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: mocks.ask }));
vi.mock("./SettingsView", async () => {
  const { createElement: h } = await import("react");
  type Props = Record<string, unknown> & { children?: React.ReactNode };
  return {
    Group: ({ children }: Props) => h("section", null, children),
    Row: ({ label, description, children }: Props) =>
      h("div", null, label as string, description as string, children),
    SecondaryButton: ({ children, onClick, disabled }: Props) =>
      h(
        "button",
        { onClick: onClick as () => void, disabled: disabled as boolean },
        children,
      ),
  };
});

import { backupPasswordProblem } from "../model/cloudBackup";
import { BackupSettings } from "./BackupSettings";

const READY: CloudBackupStatus = {
  repo: "me/backups",
  time: "22:00",
  enabled: false,
  hasPassword: true,
  lastBackup: Date.UTC(2026, 11, 29, 12),
  lastBytes: 125 * 1024 * 1024,
  lastError: null,
  notice: null,
  step: null,
};

let status: CloudBackupStatus;
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  status = READY;
  mocks.ask.mockReset();
  mocks.invoke.mockReset();
  mocks.invoke.mockImplementation(
    async (command: string, args?: Partial<CloudBackupStatus>) => {
      if (command === "cloud_backup_list") {
        const name = "hari-20261228-163000.haribackup";
        return [{ name, size: 1024, createdAt: "2026-12-28T16:30:00Z" }];
      }
      if (command === "cloud_backup_configure") status = { ...status, ...args };
      return command === "cloud_backup_now" ? undefined : status;
    },
  );
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const show = () =>
  act(async () => root.render(createElement(BackupSettings)));
const button = (text: string) =>
  [...host.querySelectorAll("button")].find(
    (entry) => entry.textContent === text,
  ) as HTMLButtonElement;
const calls = (command: string) =>
  mocks.invoke.mock.calls.filter(([name]) => name === command);

it("shows when the last backup was made and backs up at once", async () => {
  await show();
  expect(host.textContent).toContain("Last backed up");
  expect(host.textContent).toContain("2026");
  await act(async () => button("Back up now").click());
  expect(calls("cloud_backup_now")).toHaveLength(1);
});

it("can't back up before a repository and a password are set", async () => {
  status = { ...READY, hasPassword: false, lastBackup: null };
  await show();
  expect(host.textContent).toContain("Never backed up yet.");
  expect(button("Back up now").disabled).toBe(true);
  const toggle = host.querySelector<HTMLButtonElement>("[role=switch]");
  expect(toggle?.disabled).toBe(true);
});

it("turns the daily backup on at the set time", async () => {
  await show();
  const toggle = host.querySelector<HTMLButtonElement>("[role=switch]");
  await act(async () => toggle?.click());
  expect(calls("cloud_backup_configure")[0][1]).toEqual({
    repo: "me/backups",
    time: "22:00",
    enabled: true,
  });
  expect(toggle?.getAttribute("aria-checked")).toBe("true");
});

it("shows the step while it works, and what went wrong after", async () => {
  status = { ...READY, step: "Uploading" };
  await show();
  expect(button("Uploading…").disabled).toBe(true);
  act(() => root.unmount());
  root = createRoot(host);
  status = { ...READY, lastError: "No connection" };
  await show();
  expect(host.querySelector("[role=status]")?.textContent).toBe(
    "No connection",
  );
});

it("restores only after a yes", async () => {
  await show();
  await act(async () => button("Show backups").click());
  mocks.ask.mockResolvedValueOnce(false);
  await act(async () => button("Restore").click());
  expect(calls("cloud_backup_restore")).toHaveLength(0);
  mocks.ask.mockResolvedValueOnce(true);
  await act(async () => button("Restore").click());
  expect(calls("cloud_backup_restore")[0][1]).toEqual({
    name: "hari-20261228-163000.haribackup",
    password: null,
  });
});

it("asks for a long password, typed twice the same", () => {
  expect(backupPasswordProblem("short", "short")).toContain("10");
  expect(backupPasswordProblem("long enough 1", "long enough 2")).toContain(
    "different",
  );
  expect(backupPasswordProblem("long enough 1", "long enough 1")).toBeNull();
});
