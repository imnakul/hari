# Composer panel, following and webhooks (L-588, L-589, L-590)

Tier: Large. Built 2026-12-29 on top of `4c2ed046`.

## In plain words
A button beside Browser in the chat composer opens a panel above it. It shows the chat's tasks, what still needs your own eyes ("To check") and the pull requests and builds Hari watches. Items to check come by themselves from replies; Add puts in a line of your own, in a separate group with its own icon. When a followed pull request or build changes, an alert says so. Nobody has to ask an AI to watch it. A switch in Settings lets GitHub tell Hari at once through your own Cloudflare Tunnel; without it Hari looks every 2 or 5 minutes.

## Decisions
- One Session | Project switch for the whole panel, remembered. The number on the button counts this chat's open checks only.
- "To check" uses the Tasks storage with the tags `to-check` and `own-note`: no new database, and no extra tokens, because Hari reads the finished reply itself. Every normal task list, the `#` picker and the phone leave them out.
- At most 20 open items from replies per chat; the oldest leave first. A new reply on the same steps replaces the old ones. Own notes are never removed.
- Ticking archives the item. It stays visible, struck through, until the panel closes, so a wrong tick can be undone.
- "Doesn't work" writes the start of a message in the chat the item came from; it never sends.
- Pins stay as they are.
- Following starts by itself when a chat's command opens a pull request (`gh pr create`) or pushes a new tag to GitHub. The command's own output is read, so text that only mentions a push doesn't count. Follow adds others.
- A webhook message only means "something changed". The state always comes from `gh`.

## How it works
- **Panel:** `checks/ui/ChatPanelButton.tsx` (button, number, popover) → `ChatPanel.tsx` (tasks) → `ChecksSection.tsx`, `following/ui/FollowingSection.tsx`. Not in Sakha chats, inbox questions or remote chats; the button is absent while its pane is hidden.
- **From replies:** at the end of a good turn `App.tsx` calls `saveChecksFromReply` and `followFromReply`. Failed turns and habit runs are skipped; Sakhas only follow.
- **Looking up:** `useFollowing` ticks every 30 s and does nothing while nothing open is followed. One window at a time (a lease in local storage, 150 s). Pull requests every 2 min, builds every 5, one after another. A gap above 4 min means the PC slept: everything open is looked up once.
- **Result:** `applyStatus` compares old and new state and gives at most one alert per item. It goes to the toast, the Notification center and the project's sound; a muted project gets only the bell entry.
- **Webhooks:** `webhooks.rs` listens on 127.0.0.1 only (`tiny_http`), port 8787 unless changed.

## Limits
| What | Limit |
|---|---|
| Followed items | 20; finished ones leave after a day, or when closed |
| A tag that starts no build | dropped after 15 min |
| Webhook body, requests at once, remembered deliveries | 2 MB, 8, 200 |
| Connected repositories | 30 |
| Looks while GitHub messages arrive | every 12 min, as a safety net |

## Security
- Off by default. Every message needs GitHub's HMAC-SHA256 signature over the raw body, compared in constant time; unsigned ones are refused before the body is read. Only connected repositories count.
- Secret and address are in the system credential store. `webhooks.json` holds the switch, port, repository names, hook ids and a fingerprint of the address. Nothing personal is in this public repository.
- The secret goes to `gh` on standard input, not on a command line.
- Adding a webhook to a repository needs a yes in Settings. Disconnect removes it from GitHub.
- The reachability test uses a random number the listener signs with a fixed prefix, so it cannot be used to sign a message.

## Edge cases
| Case | What happens |
|---|---|
| Hari closed or PC asleep | GitHub doesn't resend; one catch-up look at start or wake |
| Tunnel down | timed checks: every 12 min if messages had come before, else 2 or 5 |
| Port taken | clear message in Settings; port can be changed |
| Address changed | the repository shows "Uses an old address" with Update |
| Many messages at once | collected for 2 s, then one look per item |
| Item removed during a look | stays removed |
| `gh` missing or signed out | the row says why; last known state stays |

## Setting up the tunnel (once)
1. Settings › Connections › Webhooks: switch on.
2. In Cloudflare, add a public host name to the existing tunnel, service `http://localhost:8787`, without an Access login.
3. Write the host name in Settings, press Save and test.
4. Type `owner/repository`, Connect, Add webhook. Needs admin rights on it.

## Acceptance criteria and tests
| Criterion | Test |
|---|---|
| Steps to test are read from real replies, others not | `parseChecks.test.ts` |
| Limits, replacing, own notes kept, hidden from task lists | `checkItems.test.ts` |
| Two groups, tick and undo, Add with Enter, "Doesn't work", Project | `ChatPanel.test.ts` |
| What is followed, meaning of answers, timing, lease, removal races, alerts | `following.test.ts` |
| Host names, which repositories count as live | `webhooks.test.ts` |
| Signature, repeats, limits, targets | unit tests in `webhooks.rs`, `follow.rs` |

## Manual checks (native app)
1. Ask a chat for something with steps to test: the number appears; the panel opens smoothly upward and is not full width.
2. Add a line, press Enter, add another; tick one and undo it.
3. "Doesn't work" puts the text in the composer; from Project scope it opens the other chat.
4. Open a pull request or push a release from a chat: it shows under Following, then an alert comes when it ends. Clicking it opens it beside the chat; the link icon opens the browser.
5. Set up the tunnel as above; Save and test says it leads to this Hari; the repository says "Connected".
6. The phone's task list has no "To check" items.

## Later
ClickUp and other services through the same listener; "To check" and Following on the phone.
