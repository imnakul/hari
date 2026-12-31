# Review — Followed pull requests wake the chat, and batched diff notes (L-608, L-609)

Created 2026-12-31 18:10 IST. Built; desktop check pending.

## Goal

- When a pull request a chat follows needs work, the chat's agent deals with it by itself, within a limit.
- Review notes on several lines and files go to the chat together.

## What is built

| Id | What | Where |
|---|---|---|
| L-608 | Failed checks, merge conflicts and new comments wake the chat that follows the pull request. It fixes, commits and pushes | `followFix.ts` (when, limits, message), `followWake.ts` (which window), `followCheck.ts` (`fixIfNeeded`), `useFollowing.ts`, `App.tsx` (the send), `follow.rs` (commit, branch, conflicts, remarks) |
| L-608 | Settings → Chat → Fix followed pull requests (off at first), and a wrench per pull request in Following | `SettingsView.tsx`, `FollowingSection.tsx` |
| L-609 | Add note beside Add to chat; marked lines; "N notes" in the diff toolbar lists them, removes one, or adds all to the chat's message box | `diffNotes.ts`, `DiffNotesButton.tsx`, `DiffCommentComposer.tsx`, `UnifiedDiffView.tsx`, `FileEditor.tsx` |

## Decisions

- User, 2026-12-31: wake the chat for all three reasons, and let it fix and push by itself with a limit on attempts.
- Off until switched on: the app is public, and an update must not make chats push or spend by themselves.
- One message per look, after the last check ended, and once per commit. Looks stay at 2 minutes even with webhooks, which report neither comments nor conflicts.
- Limits: 3 tries in a row at checks and conflicts, counted from zero after a commit has passed for 5 minutes; 5 rounds of comments. Then an alert, an amber wrench, and one click for another go.
- Only people with write access and review apps can wake a chat. The repository may be public, and a comment leads to pushed code. Remarks reach the agent marked as data.
- Comments the user's own GitHub account wrote while the chat was working count as the chat's own, so it does not wake itself.
- The agent may push only to that branch: no force push, no merging, no GitHub replies. Push hours in instruction files still apply.
- A busy, usage-limited or queued chat is asked again at the next look. Remote, orchestrated, inbox, research, Aside and Sakha chats are not woken.
- The window that has the chat open sends the message (`BroadcastChannel`); otherwise the one that looks loads the chat.
- Notes are kept per project (per pull request in the Inbox) and only while the window lives.

## Risks

- A push held back by push hours leaves the pull request red; the chat is not woken again for the same commit.
- A chat that asks before running commands waits for approval as usual.
- Comments from people without write access are never acted on, even useful ones.

## Checklist

- [x] GitHub query tried against a real pull request (no comments on it)
- [x] Tests for reasons, limits, own remarks, access, notes across files
- [ ] Desktop: wrench on and off, a failed check wakes the chat, the limit's alert and amber wrench
- [ ] Desktop: a chat open in a second window gets the message there, once
- [ ] Desktop: notes on two files, marks, list, Add notes to chat; same in a file's diff and an Inbox pull request
