import { useRef, useState, type ReactElement } from "react";
import { MessageSquarePlus, X } from "../../../shared/ui/icons";
import { Popover } from "../../../shared/ui/Popover";
import { diffCommentLocation } from "../model/diffComment";
import { removeDiffNote, sendDiffNotes, useDiffNotes } from "../model/diffNotes";

const count = (notes: number): string => `${notes} ${notes === 1 ? "note" : "notes"}`;

/** Fork (L-609): the notes waiting in this project; nothing while there are none. */
export function DiffNotesButton({ scope }: { scope: string }): ReactElement | null {
  const notes = useDiffNotes(scope);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  if (notes.length === 0) return null;
  const label = count(notes.length);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        data-diff-notes
        aria-expanded={open}
        title={`${label} waiting to go to the chat together`}
        onClick={() => setOpen((now) => !now)}
        className="flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-accent hover:bg-content/5"
      >
        <MessageSquarePlus aria-hidden className="size-3.5" strokeWidth={1.75} />
        {label}
      </button>
      {open ? (
        <Popover
          anchor={anchor}
          side="bottom"
          align="end"
          gap={6}
          width={320}
          onDismiss={() => setOpen(false)}
          ignore="[data-diff-notes]"
          role="dialog"
          aria-label="Review notes"
          className="p-2"
        >
          <ul className="max-h-72 overflow-y-auto">
            {notes.map((note) => {
              const location = diffCommentLocation(note);
              return (
                <li key={note.id} className="flex items-start gap-2 rounded-md px-1.5 py-1.5 hover:bg-content/5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[11px] text-content/55" title={location}>
                      {location}
                    </p>
                    <p className="line-clamp-3 text-[12px] whitespace-pre-wrap break-words text-content">
                      {note.comment}
                    </p>
                  </div>
                  <button
                    type="button"
                    title="Remove note"
                    aria-label={`Remove note on ${location}`}
                    onClick={() => {
                      if (notes.length === 1) setOpen(false);
                      removeDiffNote(scope, note.id);
                    }}
                    className="grid size-5 shrink-0 cursor-pointer place-items-center rounded text-content/45 hover:bg-content/10 hover:text-content"
                  >
                    <X className="size-3" strokeWidth={1.75} />
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              sendDiffNotes(scope);
            }}
            className="mt-2 inline-flex h-7 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-content px-2.5 text-[12px] font-medium text-background-base hover:opacity-80"
          >
            <MessageSquarePlus aria-hidden className="size-3.5" strokeWidth={1.75} />
            Add {label} to chat
          </button>
        </Popover>
      ) : null}
    </>
  );
}
