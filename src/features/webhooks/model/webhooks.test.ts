import { expect, it } from "vitest";
import { liveRepos, parseHost, type WebhooksStatus } from "./webhooks";

const status = (over: Partial<WebhooksStatus> = {}): WebhooksStatus => ({
  enabled: true,
  running: true,
  port: 8787,
  host: "hooks.example.com",
  repos: [
    { repo: "Me/App", current: true, lastEventAt: 5 },
    { repo: "me/silent", current: true, lastEventAt: null },
    { repo: "me/moved", current: false, lastEventAt: 5 },
  ],
  ...over,
});

it("trusts only repositories whose messages really arrive", () => {
  expect([...liveRepos(status())]).toEqual(["me/app"]);
  expect(liveRepos(status({ running: false })).size).toBe(0);
  expect(liveRepos(null).size).toBe(0);
});

it("takes a host name out of what was pasted", () => {
  expect(parseHost(" https://Hooks.Example.com/hooks/github?x=1 ")).toBe("hooks.example.com");
  for (const bad of ["", "localhost", "127.0.0.1", "a b.com", "-a.com", "example.com:80"])
    expect(parseHost(bad)).toBeNull();
});
