# Style panel in the composer (L-612) — spec

- Tier: standard · Snapshot: 44e34e37, 2026-12-31 · Mock-up: `prototypes/style-panel/`

## In plain words

A **Style** button sits at the right of the composer's top row. It opens a glass panel of small
pictures: looks, parts, layouts, colours, type, motion and rules. Click one to use it, click
"Avoid" to rule it out, and watch a small sample screen change as you pick. The picks go with
the next message only, or are saved for the project, so every new chat there starts with them.

## Decisions

- **Two sets of picks.** Message picks live per chat in memory; project picks are stored on this
  computer, keyed by the project folder. The scope switch chooses which set is being edited.
  "Save for project" moves the message picks over.
- **Message picks travel in the message text**, as a short section at its end
  (`---` / `Style for this message` / lines). So queued, steered, edited, cloud and phone messages
  carry it with no extra plumbing. The desktop chat folds the section away under "Style".
- **The project style is sent once per chat** (`<hari_style>`), again only when it changes or after
  the chat is compacted. Clearing it sends one line. Same receipt pattern as Visual answers (L-478).
- **Options are plain data** (`styleOptions.ts`). The Rules tab is the Insights collection (L-610).
- **Single pick per group**, except parts, effects, responses and rules. A look sets the colour,
  surface, type, weight, roundness and motion at once; each can then be changed.
- **3 versions** belongs to the message only.

## Acceptance criteria

- AC-1 Picking an option twice removes it; picking another in the same single group replaces it.
- AC-2 Picking a look replaces colour, surface, type, weight, roundness and motion, and keeps
  parts, layout and rules.
- AC-3 A sent message ends with the style section; the picks clear only after the send is accepted.
  A native command (`/compact`) goes out without it and keeps the picks.
- AC-4 Style picks with an empty text can be sent; the message reads "Use this style."
- AC-5 The first turn of a chat in a project with a style carries it once; the second turn doesn't;
  a changed style is sent again; a cleared one costs one line; after compaction it is sent again.
- AC-6 Side chats, managed runs, orchestration leads and native commands never carry a project style.
- AC-7 Search finds options by feeling ("lands softly" lists Ease-out and Soft spring).
- AC-8 Esc, an outside click and Done close the panel and return focus to the button. While it is
  open the reading line steps aside.
- AC-9 With reduced motion on, nothing moves; pictures only change.

## Tests

`stylePicks.test.ts` (AC-1, 2, 7, brief, section split), `styleStore.test.ts` (AC-5),
`Composer.style.test.ts` (AC-1, 3, 4, 8), `localTurnSubmission.test.ts` (AC-6), `AgentTranscript.test.ts`.

## Manual checks

The real window: glass over the wallpaper, panel height in a short window, and a first and second
message in a project with a saved style.
