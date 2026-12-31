# Review — Insights in Learn, and the reading line (L-610, L-611)

Created 2026-12-31 21:30 IST. Tier: Large. Snapshot: 9a66af7b.

## Idea

**In plain words.** While the agent works, the space above the message box shows one short
thought about design, motion, UX or product. A click opens it in place into a card with a
picture, why it is true, where it applies and when not to use it. Tick means "we know this" and
shows it less; Save shows it more; Next moves on. The same cards live in Learn under a new tab,
Insights, on the desktop and the phone, and ticks and saves sync between them.

User decisions, 2026-12-31 (from the approved mock-up in `prototypes/style-panel/`):

- One setting for the space above the composer: Mascot, Reading line or Off.
- 11 seconds per thought. New thoughts slide in from the right; "another chat finished" from the left.
- Tick: comes less often. Save: comes more often. Nothing, including hover, means nothing.
- Clicking opens the card in place: no popover, no modal. Next swaps it while the card stays open.
- One tab for everything, each card labelled Law, Principle, Tip, Fact or Research.
- Two picture styles: soft glass inside cards, bold shapes for thumbnails and the phone.

## Research

- Every card with a source was checked against that page on 2026-12-31. Cards without one are
  labelled Common practice.
- Laws of UX is CC BY-NC-ND and Nielsen Norman Group allows links and short quotes only, so all
  words and pictures are our own, with a link to the source.

## Plan

**Data**
- `src/features/learn/model/insights.ts`: the cards, marks and the pick. Pure, no browser APIs.
  Copied unchanged to `mobile/src/features/learn/shared/insights.ts`; so is `insightArt.ts` (bold
  pictures as SVG text). A test compares the copies.
- A mark is a Learn record of the existing kind `setting`: id `insight:<card id>`, text `known` or
  `saved`. One mark per card, so ticking a saved card replaces the save. No mark: no record. This
  needs no change to Rust, Convex or the phone's database.
- Pick: weight 2.5 saved, 0.25 known, 1 otherwise; the last 5 are left out.

**Desktop**
- `InsightPicture`: glass scenes are data (`insightScenes.ts`) drawn by one component on a 480 × 300
  stage scaled to its box with a ResizeObserver. Before and After differ only in transform and opacity.
- `InsightsPanel` in `LearnView` as section `insights`; not a `LearnTrack`, which validates questions.
- `ReadingLine` in the Composer, absolute above it, so the chat never shifts.
- Setting: a second flag `hari.composerReadingLine` beside the mascot's own flag, whose load and save
  functions stay as upstream has them. Space = line on ? line : mascot on ? mascot : off.

**Phone**: an Insights segment with bold pictures, filters, tick, save and a card that opens in place.
No reading line there.

### States of the reading line

| State | Event | Next | What is seen |
|---|---|---|---|
| Hidden | agent starts, chat on screen, nothing else open above | Line | First thought after 0.5 s |
| Line | 11 s pass | Line | Old leaves left, new arrives from the right |
| Line | pointer or focus on it | Line | Nothing changes; the clock keeps running |
| Line | another chat finishes | Notice | Arrives from the left, with Open chat |
| Notice | 11 s, or Open chat | Line | |
| Line | click on the words | Card | Line grows upward into the card |
| Card | Next | Card | Words and picture swap; height never shrinks, so Next stays put |
| Card | click the title, Escape, Use in this message | Line | Card shrinks back into the line |
| Card | agent finishes | Card | Stays until closed, then hides |
| Line | agent finishes, question asked, picker opened, chat hidden | Hidden | Clock stops |

### Acceptance criteria

- AC-1 Setting has three choices; Mascot stays the default, and someone who had it off stays off.
- AC-2 With the line on and the agent working, a thought shows and changes every 11 s.
- AC-3 Tick and Save write one record each, replace each other, and a second click removes the mark.
- AC-4 A failed save puts the old mark back and says so in the line.
- AC-5 Opening, Next and closing follow the table; Escape closes the card and does not stop the agent.
- AC-6 A finished chat other than this one, not already seen, shows once, from the left.
- AC-7 "Use in this message" puts the rule at the caret without removing the draft.
- AC-8 With reduced motion, things fade and do not slide.
- AC-9 Learn → Insights lists every card, filters by subject, label and mark, and opens one in place.
- AC-10 The phone shows the same cards and marks, offline too.

### Ordering

- A swap is prepare → old leaves → new arrives. If the state changes meanwhile (card opened, hidden,
  unmounted), the pending swap is dropped.
- The mark is shown at once, then written; `saveLearn` runs writes in order and restores on failure.

## Todos

- [x] Cards, marks, pick, with tests
- [x] Bold pictures and glass scenes, checked by screenshot
- [x] Insights tab on the desktop
- [x] Setting
- [x] Reading line, with tests
- [x] Phone tab, with tests
- [x] Records
- [ ] Manual checks (below)

## Issues and fixes

- The line had square corners: `GlassBackdrop` takes its radius from its parent, so the radius sits there.
- The mascot and the line could both show if both flags were on: the composer now reads the one choice for both.

## Learnings

- Run the phone's tests from the repo root (`npx vitest run --config mobile/vitest.config.ts`), as CI does. From `mobile/`, the files in `tests/mobile`, such as the shared-copies check, fail to load.

## Done

Built 2026-12-31 23:24 IST; automated checks and browser screenshots pass. Not checked in the app or on a phone.

Manual checks:
- Settings → While the agent works → Reading line. Send a long task: thoughts change every 11 s.
- Open a thought, press Next a few times, close with Escape: the agent keeps running.
- Tick and save one; find it in Learn → Insights under Known and Saved, then on the phone.
- Let another chat finish: its notice comes from the left, and Open chat goes there.
- With a wallpaper on, the line and the open card stay easy to read.
