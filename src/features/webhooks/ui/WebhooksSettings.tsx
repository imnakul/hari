import { useEffect, useState, type ReactElement } from "react";
import { X } from "../../../shared/ui/icons";
import { Toggle } from "../../../shared/ui/Toggle";
import { parsePort } from "../../aside-link/model/asideSettings";
import { isRepo } from "../../following/model/followItem";
import {
  addWebhookRepo,
  configureWebhooks,
  DEFAULT_WEBHOOK_PORT,
  parseHost,
  removeWebhookRepo,
  testWebhooks,
  webhooksStatus,
  type WebhookRepo,
  type WebhooksStatus,
} from "../model/webhooks";

const input =
  "min-w-0 flex-1 rounded-lg border border-content/15 bg-content/3 px-3 py-2 text-[13px] outline-none placeholder:text-content/35 focus:border-content/35";
const button =
  "shrink-0 rounded-lg bg-selection px-3 py-2 text-[13px] font-medium transition-transform duration-100 hover:bg-selection-hover active:scale-96 disabled:opacity-40 disabled:active:scale-100";

const TONE = { ok: "text-emerald-500", warn: "text-amber-500", muted: "text-content/45" } as const;

function statusLine(status: WebhooksStatus): { text: string; tone: keyof typeof TONE } {
  if (!status.enabled)
    return {
      text: "Off. Followed pull requests are looked up every 2 minutes, builds every 5.",
      tone: "muted",
    };
  if (!status.running) return { text: status.error || "Not listening.", tone: "warn" };
  return { text: `Listening on this computer only, at http://localhost:${status.port}`, tone: "ok" };
}

function repoLine(repo: WebhookRepo): { text: string; tone: keyof typeof TONE } {
  if (!repo.current) return { text: "Uses an old address", tone: "warn" };
  if (!repo.lastEventAt) return { text: "No message since Hari started", tone: "muted" };
  const time = new Date(repo.lastEventAt).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  return { text: `Connected, last message ${time}`, tone: "ok" };
}

/** Fork (L-590): GitHub tells Hari about changes through the user's own tunnel. */
export function WebhooksSettings(): ReactElement {
  const [status, setStatus] = useState<WebhooksStatus | null>(null);
  const [host, setHost] = useState("");
  const [port, setPort] = useState("");
  const [repo, setRepo] = useState("");
  /** The repository waiting for a yes before anything changes on GitHub. */
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let disposed = false;
    let initial = true;
    const load = async (): Promise<void> => {
      try {
        const next = await webhooksStatus();
        if (disposed) return;
        if (initial) {
          setPort(String(next.port));
          setHost(next.host);
        }
        initial = false;
        setStatus(next);
      } catch (reason) {
        if (!disposed) setError(String(reason));
      }
    };
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, []);

  const act = async (action: () => Promise<string | void>): Promise<void> => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice((await action()) ?? "");
      setStatus(await webhooksStatus());
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const line = status ? statusLine(status) : null;
  const hostValue = parseHost(host);
  const portValue = parsePort(port);
  const repoName = repo.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/, "");

  const connect = (name: string): Promise<void> =>
    act(async () => {
      await addWebhookRepo(name);
      setAsking(null);
      setRepo("");
      return `GitHub will now tell Hari about ${name}.`;
    });

  return (
    <div data-setting-id="webhooks" className="flex flex-col gap-5 border-t border-stroke pt-8">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-content">Webhooks</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-pretty text-content/45">
            GitHub tells Hari the moment a followed pull request or build changes, through your own
            Cloudflare Tunnel. Without this, Hari looks every few minutes.
          </p>
        </div>
        <Toggle
          label="Receive webhooks"
          on={status?.enabled ?? false}
          disabled={!status || busy}
          onChange={(enabled) =>
            void act(async () => {
              const next = await configureWebhooks({
                enabled,
                port: status?.port ?? DEFAULT_WEBHOOK_PORT,
                host: status?.host ?? "",
              });
              // An address saved before comes back with the switch.
              setHost((now) => now || next.host);
            })
          }
        />
      </div>

      {line ? (
        <p role="status" className={`text-[12px] ${TONE[line.tone]}`}>
          {line.text}
        </p>
      ) : (
        <div aria-busy="true" aria-label="Loading webhook status" className="h-4 w-48 animate-pulse rounded bg-content/5" />
      )}

      {status?.enabled ? (
        <div className="flex flex-col gap-4 rounded-xl border border-stroke px-4 py-4 text-[12px] leading-relaxed text-content/55">
          <div className="flex flex-col gap-2">
            <h3 className="font-medium text-content/80">1. Your tunnel address</h3>
            <p>
              In Cloudflare, open your tunnel and add a public host name whose service is{" "}
              <code className="rounded bg-content/5 px-1 py-0.5 select-text">
                http://localhost:{status.port}
              </code>
              . Leave it without a Cloudflare Access login. Then write it here.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                className={input}
                aria-label="Tunnel address"
                aria-invalid={host.trim() !== "" && !hostValue ? true : undefined}
                placeholder="hooks.example.com"
                spellCheck={false}
                value={host}
                onChange={(event) => setHost(event.target.value)}
              />
              <button
                type="button"
                className={button}
                disabled={busy || !hostValue}
                onClick={() =>
                  void act(async () => {
                    if (!hostValue) return;
                    if (hostValue !== status.host)
                      await configureWebhooks({ enabled: true, port: status.port, host: hostValue });
                    setHost(hostValue);
                    await testWebhooks();
                    return "The address leads to this Hari.";
                  })
                }
              >
                {hostValue && hostValue === status.host ? "Test" : "Save and test"}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="font-medium text-content/80">2. Repositories</h3>
            {status.repos.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {status.repos.map((item) => {
                  const state = repoLine(item);
                  return (
                    <li key={item.repo} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-[13px] text-content/85">{item.repo}</span>
                      <span className={`shrink-0 ${TONE[state.tone]}`}>{state.text}</span>
                      {item.current ? null : (
                        <button
                          type="button"
                          className={button}
                          disabled={busy}
                          onClick={() => void connect(item.repo)}
                        >
                          Update
                        </button>
                      )}
                      <button
                        type="button"
                        className="flex size-6 shrink-0 items-center justify-center rounded-md text-content/40 hover:bg-content/10 hover:text-content disabled:opacity-40"
                        aria-label={`Disconnect ${item.repo}`}
                        title="Disconnect: removes the webhook from GitHub"
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            await removeWebhookRepo(item.repo);
                            return `Removed the webhook from ${item.repo}.`;
                          })
                        }
                      >
                        <X aria-hidden className="size-3.5" strokeWidth={1.75} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {asking ? (
              <div className="flex flex-col gap-2 rounded-lg bg-content/5 p-3">
                <p>
                  This adds a webhook to <strong className="font-medium text-content/85">{asking}</strong> on
                  GitHub. It sends pull request, review, check and build changes to{" "}
                  <span className="break-all">{status.host}</span>. You can disconnect it here any time.
                </p>
                <div className="flex gap-2">
                  <button type="button" className={button} disabled={busy} onClick={() => void connect(asking)}>
                    {busy ? "Adding…" : "Add webhook"}
                  </button>
                  <button type="button" className={button} disabled={busy} onClick={() => setAsking(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  className={input}
                  aria-label="Repository to connect"
                  placeholder="owner/repository"
                  spellCheck={false}
                  value={repo}
                  onChange={(event) => setRepo(event.target.value)}
                />
                <button
                  type="button"
                  className={button}
                  disabled={busy || !status.running || !status.host || !isRepo(repoName)}
                  title={status.host ? undefined : "Save your tunnel address first"}
                  onClick={() => setAsking(repoName)}
                >
                  Connect
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="whitespace-pre-wrap break-words rounded-lg bg-red-500/5 p-3 text-[12px] leading-relaxed text-red-400">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-[13px] text-emerald-500">
          {notice}
        </p>
      ) : null}

      {status ? (
        <details className="text-[12px] text-content/45">
          <summary className="cursor-pointer">Connection details</summary>
          <div className="mt-4 flex flex-col gap-3 leading-relaxed">
            <p>
              Only messages signed with this computer’s secret are accepted. The address and the secret
              are kept in the system credential store. A message only says that something changed; Hari
              then reads the real state from GitHub with your own sign-in. This works while Hari is open.
            </p>
            <label className="flex flex-col gap-1.5 text-content/65">
              Port
              <span className="flex max-w-60 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  className={`${input} tabular-nums`}
                  value={port}
                  aria-invalid={port.trim() && portValue === null ? true : undefined}
                  onChange={(event) => setPort(event.target.value)}
                />
                <button
                  type="button"
                  className={button}
                  disabled={busy || portValue === null || portValue === status.port}
                  onClick={() =>
                    void act(async () => {
                      if (portValue === null) return;
                      await configureWebhooks({ enabled: status.enabled, port: portValue, host: status.host });
                      return `Port saved. Change the service in Cloudflare to http://localhost:${portValue} too.`;
                    })
                  }
                >
                  Save
                </button>
              </span>
            </label>
            {port.trim() && portValue === null ? (
              <p role="alert" className="text-red-400">
                Use a port from 1024 to 65535.
              </p>
            ) : null}
          </div>
        </details>
      ) : null}
    </div>
  );
}
