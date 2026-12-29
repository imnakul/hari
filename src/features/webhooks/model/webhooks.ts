import { invoke } from "@tauri-apps/api/core";

/** Fork (L-590): the switch in Settings that lets GitHub tell Hari about changes. */

export type WebhookRepo = {
  repo: string;
  /** False when the public address changed since its webhook was made. */
  current: boolean;
  /** When GitHub last reached this computer for it, in ms. */
  lastEventAt?: number | null;
};

export type WebhooksStatus = {
  enabled: boolean;
  running: boolean;
  port: number;
  /** The public host name that leads to this computer, without `https://`. */
  host: string;
  error?: string | null;
  repos: WebhookRepo[];
};

/** Sent to every window when GitHub reports a change. */
export type WebhookEvent = {
  repo: string;
  event: string;
  numbers: number[];
  /** Branch or tag the event is about. */
  gitRef?: string | null;
  runId?: number | null;
};

export const WEBHOOK_TAURI_EVENT = "monocode-webhook";
export const DEFAULT_WEBHOOK_PORT = 8787;

export function webhooksStatus(): Promise<WebhooksStatus> {
  return invoke<WebhooksStatus>("webhooks_status");
}

export function configureWebhooks(settings: {
  enabled: boolean;
  port: number;
  host: string;
}): Promise<WebhooksStatus> {
  return invoke<WebhooksStatus>("webhooks_configure", settings);
}

/** Resolves when the public address really leads to this Hari. */
export function testWebhooks(): Promise<void> {
  return invoke<void>("webhooks_test");
}

export function addWebhookRepo(repo: string): Promise<WebhooksStatus> {
  return invoke<WebhooksStatus>("webhooks_add_repo", { repo });
}

export function removeWebhookRepo(repo: string): Promise<WebhooksStatus> {
  return invoke<WebhooksStatus>("webhooks_remove_repo", { repo });
}

export function webhookUrl(host: string): string {
  return `https://${host}/hooks/github`;
}

/** The host name in what was typed or pasted, or null when it is not one. */
export function parseHost(text: string): string | null {
  const host = text
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.$/, "");
  if (host.length > 253 || !host.includes(".")) return null;
  const labels = host.split(".");
  const valid = labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
  return valid && /[a-z]/.test(labels.at(-1) ?? "") ? host : null;
}

/** Repositories whose messages do arrive, in lower case. */
export function liveRepos(status: WebhooksStatus | null): Set<string> {
  if (!status?.running) return new Set();
  return new Set(
    status.repos
      .filter((repo) => repo.current && repo.lastEventAt)
      .map((repo) => repo.repo.toLowerCase()),
  );
}
