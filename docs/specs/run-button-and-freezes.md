# Review — Run button, and fewer and better-recorded freezes (L-600 to L-604)

Created 2026-12-30 IST. Built; desktop check pending.

## Goal
- Run a PowerShell block of a reply from the chat.
- From the 30 Dec freeze review: stop terminal calls from holding the window, leave a record
  when Hari stops answering, notice low memory on Windows, and answer the phone in time.

## What is built
| Id | What | Where |
|---|---|---|
| L-600 | Play button on PowerShell blocks. Always opens a **new** terminal in the project's terminal area, in the chat's folder, and types the command. Several lines run as one script (`. { … }`). Windows, local projects only | `runCommand.ts`, `BlockActions.tsx`, `terminalLifecycle.ts`, `openProjectTerminal` in `App.tsx` |
| L-601 | Typing, resizing and closing a terminal run off the window's thread. The page sends one call at a time per terminal, so typing stays in order | `pty.rs`, `pty.ts` |
| L-602 | `freezes.log` in the app data folder: when the window's thread (5 s) or a page (15 s) stops answering, when it is back, free memory, time since waking | `freeze_recorder.rs` |
| L-603 | Windows reports low memory. Hari then trims hidden chats, with the Process Monitor on or off | `resources.rs`, `useMemoryPressure.ts`, `pressureSources` |
| L-604 | The phone's project changes answer within 12 s; files not read by then are listed without their lines | `mobileProjectChanges` |

## Decisions
- **No administrator route.** Commands run with normal rights; one that needs an administrator
  fails with Windows' own message.
- **A new terminal each time**, so a command can't land in a program already running.
- Low memory: under 10% of reservable memory (commit) or 5% of RAM free; over at 15% and 8%.
- The recorder only records. It never reloads or stops anything, and writes no chat text,
  commands or project names.
- Held off: automatic reload of a stuck page, memory profiling, changes to MCP processes.

## Risks
- Moving terminal calls to other threads could reorder typing: covered by the one-call lane and tests.
- An open Windows menu or dialog may count as a stopped window in `freezes.log`.

## Checklist
- [ ] Run on a one-line and a several-line PowerShell block; a second Run opens a second terminal
- [ ] No Run button on other code blocks or in remote projects
- [ ] New terminal button and Ctrl+` still open one running terminal
- [ ] Type fast, paste a long text, resize, close a busy terminal
- [ ] Phone: Changes of a project with many files
