# Parked ideas

Ideas we have looked into and decided to come back to later. Each section says what we
are trying to do, what is already done, and what each parked idea needs before it can be
built. When an idea is picked up, move it into a spec (`docs/specs/`) and delete it here.

## Instant AI helpers (warm helper lane)

**Goal.** AI helpers (Improve prompt, Reframe, Sharpen, chat titles, commit messages and
the planned reply suggestions) should answer as fast as the model allows. Most of the
wait today is the provider's CLI starting (Node or Bun boot, config, sign-in, MCP
servers), not the model. Reply suggestions need this most: they should be ready while
the user is still reading the reply.

**Already warm** (checked 2026-12-16 on `nakul/windows-support-upstream-0.16.0`):

- OpenCode: helpers run on a long-lived `opencode serve` (`opencodeText.ts`, `ensureLive`).
- Claude: one live `stream-json` process is reused while its settings match (`claudeText.ts`).
- Codex: the long-lived `codex app-server`.
- Antigravity: done in L-542. One warm `agy acp` gives each helper call a fresh session.

**Parked, in order of expected payoff:**

### 1. Command Code: launch early, send the prompt later

- **Context.** Command Code has no server or ACP mode. Its headless mode (`cmd -p`) runs
  one query and exits, so every helper call pays the full start-up time
  (`commandCodeHelper.ts`). Docs: <https://commandcode.ai/docs/core-concepts/headless>.
- **Idea.** Command Code reads piped stdin when no query argument is given. Start
  `cmd -p` early (for suggestions, when the reply starts streaming) with stdin left open,
  so its start-up runs while the user is reading. Write the prompt and close stdin when it
  is needed. Keep one spare process ready and replace it after each use.
- **Unknowns to test first.** Does `cmd -p` do its start-up work before stdin closes, or
  only after it has read the whole input? (If it waits, there is no gain.) How long does a
  spare process stay usable (sign-in expiry)? What does an unused spare cost in memory?
- **Test.** Time `cmd -p` with the prompt as an argument against a process launched
  10 s earlier and fed through stdin. Ship it only if the saving is clear; otherwise keep
  the one-off call.

### 2. A separate Claude process for helpers

- **Context.** `claudeText.ts` keeps a single live process (`let live`). Its settings key
  includes `helperOnly` and `webTools`. Switching between helper calls (tools off) and
  other text jobs (titles, commit messages, side questions), or between Reframe with web
  and without, restarts that process, so helpers often start cold.
- **Idea.** Keep one live process per settings key, at most two or three, each with its
  own idle timeout (like L-542's 10 minutes). Helpers then stop evicting other text jobs.
- **Watch.** Memory per extra Claude process. Interactive Claude (L-82) has its own owner
  and must stay untouched. Account switching (`providerAccountId`) must still start a
  matching process.
- **Test.** Unit tests in the style of `claudeText` for two keys living side by side, plus
  timing logs comparing helper calls before and after.

### 3. Faster first word

- **Context.** Even with a warm process, a helper waits for the model's first token.
- **Ideas.**
  - Put the fixed instructions first and the changing text (draft, reply) last in every
    helper prompt, so the provider's prompt cache can reuse the shared start.
  - Use the smallest non-reasoning model the helper allows, with thinking off.
  - Cap output (for suggestions, about 150 tokens).
  - Stream the output and show each suggestion chip as soon as its line is complete.
- **Watch.** Which providers actually cache through their CLI is unknown; measure before
  and after. Prompt-order changes touch `promptImprove.ts` and `promptModes.ts`, so their
  tests must still pass and the reply format must not change.
- **Test.** Use the debug inspector's helper traces to compare time to first token per
  provider, on the same prompt, before and after.

## Interactive Claude: private chats and orchestration leads

**Goal.** Let Interactive Claude (the real `claude` CLI that Hari runs in its own hidden
terminal) do the two things that still need Structured: private chats and leading an
orchestration run. Checked 2026-12-16. Since L-543 Interactive refuses each case with its
own message instead of the old "needs native transcript storage".

**Background.** Interactive Claude is not a separate window or terminal: Hari starts the
CLI in a terminal it owns (`claude_interactive.rs`, a PTY), types each message into it,
and rebuilds the chat from Claude's own saved conversation file
(`<account>/projects/<project>/<id>.jsonl`). The user sees a normal Hari chat; Open native
terminal shows the CLI itself. Everything below follows from that.

### 1. Private chats (hidden chats that are never saved)

- **What they are.** `Session.ephemeral`: chats that live only in memory and are never
  listed, such as a Sakha's habit runs. Hari never saves them; the provider is asked to
  keep the conversation in memory only (`SendTurnInput.ephemeral`).
- **Why Interactive can't.** Claude Code saves every interactive conversation to disk.
  `--no-session-persistence` works only in print mode (`-p`), which is not the terminal
  Interactive uses. The setting `cleanupPeriodDays: 0` turns saving off everywhere, which
  would also break Interactive's own transcript reading and resume.
- **Possible workaround.** Run the private chat Interactive anyway, then delete its
  `.jsonl` (and any files Claude keeps beside it) when the run ends. Hari already knows
  the file's path for each account (`claude_interactive.rs`, transcript path checks).
- **Risks.** A crash or forced quit leaves the file behind: sweep leftovers on the next
  start. The conversation is on disk while the run lasts, so it is "deleted after",
  not "never saved". Claude may also keep shell snapshots, todos or file history
  elsewhere in the account folder: list them before promising privacy.
- **Related gap.** Structured Claude leaves a file too: see part 5.
- **Value.** Low today: private chats are mostly background runs, which L-541 already
  switches to Structured. Revisit only if a visible private Interactive chat is wanted.

### 2. Orchestration lead: the control key

- **Why.** A lead runs the `control` CLI with `HARI_CONTROL_TOKEN`. `configure_child`
  (`control.rs`) adds it only when Hari spawns the provider directly. Interactive Claude
  is started in a terminal, which strips `CONTROL_ENV` and adds only the app key
  (`app_env`, L-467).
- **Fix.** Add `control_env` beside `app_env`. Either restart the terminal with
  `--resume` when a run starts (model changes already resume the same native session),
  or give the terminal a standing control key that is usable only while its run is
  active, as L-467 does for the app key.
- **Test.** Rust tests in the style of
  `terminal_turns_use_the_app_only_while_the_mode_stays_on`: the key works only during
  an active run and is closed when the run finishes, pauses or the window closes.

### 3. Orchestration lead: the run instructions

- **Why.** Every lead turn gets a long `<hari_orchestration>` block appended
  (`orchestration.ts`, about 2,500 characters). In a terminal it would be typed into
  every message and fill the native transcript.
- **Fix.** Pass it once at launch with `--append-system-prompt-file`. Claude Code's
  current CLI reference lists `--append-system-prompt` without a print-only note; older
  docs said print-only, so check it on the installed CLI first.
- **Risk.** Instructions added at launch stay for the whole terminal: when the run
  ends, restart with `--resume` without the file so later turns are ordinary chat.

### 4. Orchestration lead: hidden worker-result turns

- **Why.** Worker results reach the lead as internal app turns (`block.internal`, kept
  hidden in `sessionStore.ts`). Interactive rebuilds the chat from Claude's own file,
  where those turns look like messages the user typed.
- **Fix.** When the L-82 submission ledger matches a sent turn to its native copy, carry
  the `internal` flag over, so the transcript hides it as Structured does.
- **Test.** Interactive reconciliation tests: an internal turn sent by the app stays
  hidden after a reload; a turn the user types in the native terminal still shows.

### 5. Structured Claude private chats still leave Claude's own file

- **Found** 2026-12-16 while checking part 1. Parked: private chats aren't in use now.
- **Why.** Only Hari's isolated helper calls (titles, summaries) pass
  `--no-session-persistence` (`claudeProtocol.ts`, `isolated`). A private chat on
  Structured Claude is a normal spawn (`claude.ts`, `buildClaudeSpawnArgs`), so Claude
  saves its `.jsonl` in the account folder even though Hari never saves the chat.
- **Fix.** Pass `--no-session-persistence` when `SendTurnInput.ephemeral` is set. It
  works in print mode, which Structured uses. About a one-line change plus a protocol test.
- **Check first.** With the flag, Claude can't resume that conversation, so a private
  chat whose Claude process restarts mid-run (crash, settings change) loses its context.
  Confirm private chats are short-lived and never resumed, or accept that loss.

**Order and size.** Parts 2–4 together are Large (Rust, harness, transcript). Write a
spec before building. The desktop check stays with the user: signed-in Windows, a run
with two workers, worker results hidden, Stop and Resume. Part 1 is separate and
optional.

## Live task list in Interactive Claude chats

**Goal.** In Claude's Interactive CLI mode, show what the Claude desktop app shows: one
intro sentence, a list of steps that tick off as Claude works, and under it a live line
with the current action and its time ("Capturing the landing hero… 41s"). The block stays
below the newest message, so messages push up above it.

**Status.** Researched 2026-12-29. No code written. Nakul decides later whether to build it.

**What we found** (Claude Code 2.1.358):

- Claude Code has its own task tools (`TaskCreate`, `TaskUpdate`), but newer models don't
  get them by default. The docs list Opus 4.7, Sonnet 4.6, Haiku 4.5 and earlier as having
  them. `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` turns them on for every model (needs 2.1.233 or
  later). Docs: <https://code.claude.com/docs/en/env-vars>,
  <https://code.claude.com/docs/en/tools-reference>.
- Tested in print mode (`claude -p`, Haiku): with the switch at `1`, Claude made a two-step
  list and ticked it off; at `0` the tools were missing. `CLAUDE_CODE_ENABLE_TASKS=1` did
  not turn them on. The switch has **not** been tried in the real interactive terminal.
- None of the 43 terminal chats with 10 or more tool calls in the 45 days before had a list.
- Hari already reads these tools and draws a Tasks card (L-441), but the card stays where
  it first appeared in the chat.

**Cost.** Sending a list update on its own makes Claude re-read the chat once more, like any
other tool call. In 11 Claude desktop chats that used lists, those separate updates were
0.2% to 6.4% of the chat's cost, about 3% typically (estimated from recorded token counts
with cache reads at 0.1×, cache writes at 1.25× and output at 5×). The live line needs no
extra tokens: Hari already receives each action.

**Design if built.**

- Set the switch when Hari starts Interactive Claude (`src-tauri/src/claude_interactive.rs`).
- Send one short note per chat, again after compaction, as Visual answers does (L-478):
  make a list only for work with three or more steps, and send each update together with
  the next real step, which lowers the cost.
- Draw the running turn's list last in `AgentTranscript.tsx`, reusing `TaskListPreview.tsx`,
  with the live line under it. When the turn ends, it folds with the finished work.
- A setting, on by default. Off means no switch, no note and no extra cost; the live line
  can stay. Check the phone too (`mobileTranscript.ts` draws the same blocks).

**Test first.** Does the switch work in the interactive terminal, including on a resumed
chat? Do updates arrive while Claude works, or only at the end? Does the note stop lists on
small tasks?
