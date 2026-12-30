import { useEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { Check, CheckCheck, MessageSquarePlus, PenLine, Plus, Sparkles } from "../../../shared/ui/icons";
import type { IconComponent } from "../../../shared/ui/icons";
import { RevealHeight } from "../../../shared/ui/RevealHeight";
import { OPEN_NOTIFICATION_SESSION_EVENT } from "../../notifications/model/notificationCenter";
import type { LiveList } from "../../sessions/ui/useLiveList";
import type { Task } from "../../tasks/tasks";
import {
  addOwnNote,
  checkGroups,
  checkText,
  doesNotWorkText,
  editOwnNote,
  OWN_NOTE_MAX,
  setCheckDone,
  type ChecksScope,
} from "../model/checkItems";
import { requestCheckReply } from "../model/checkReply";
import {
  PANEL_ICON_BUTTON,
  PANEL_INPUT,
  PanelEmpty,
  PanelProblem,
  PanelSection,
  PanelTextButton,
} from "./panelParts";

type Chat = { id: string; cwd: string };

const TEXT =
  "min-w-0 flex-1 whitespace-pre-wrap break-words py-[3px] text-left text-[12.5px] leading-snug";

const isDone = (task: Task): boolean => task.archivedAt !== undefined;

/** The box a note is written or changed in: Enter saves, Shift+Enter breaks the line. */
function NoteBox({
  inputRef,
  label,
  placeholder,
  value,
  onChange,
  onSave,
}: {
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (text: string) => void;
  onSave: () => void;
}): ReactElement {
  return (
    <textarea
      ref={inputRef}
      rows={1}
      autoFocus
      maxLength={OWN_NOTE_MAX}
      className={`${PANEL_INPUT} field-sizing-content block max-h-48 resize-none`}
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onFocus={(event) => {
        const end = event.currentTarget.value.length;
        event.currentTarget.setSelectionRange(end, end);
      }}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
        event.preventDefault();
        onSave();
      }}
    />
  );
}

function CheckRow({
  task,
  otherChat,
  chatAction,
  added,
  onDone,
  onAddToChat,
  onEdit,
}: {
  task: Task;
  otherChat: boolean;
  /** What the chat button does with this item, for its label. */
  chatAction: { label: string; title: string };
  added: boolean;
  onDone: (done: boolean) => void;
  onAddToChat: () => void;
  /** Only the user's own notes can be changed. */
  onEdit?: () => void;
}): ReactElement {
  const done = isDone(task);
  const text = checkText(task);
  const words = (
    <>
      {text}
      {otherChat ? <span className="text-[11px] text-content/40"> · another chat</span> : null}
    </>
  );
  return (
    <li className="flex items-start gap-1 rounded-md py-0.5 pl-1 pr-1 hover:bg-content/5">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={task.title}
        onClick={() => onDone(!done)}
        className="group flex size-6 shrink-0 items-center justify-center rounded-md transition-[scale] duration-100 active:scale-96"
      >
        <span
          aria-hidden
          className={`flex size-3.5 items-center justify-center rounded-[4px] border transition-colors duration-100 ${
            done
              ? "border-accent bg-accent text-white"
              : "border-content/30 text-transparent group-hover:border-content/60"
          }`}
        >
          <Check className="size-3" strokeWidth={2.5} />
        </span>
      </button>
      {onEdit && !done ? (
        <button
          type="button"
          title="Click to edit"
          className={`${TEXT} cursor-text rounded-md text-content/85 hover:text-content`}
          onClick={onEdit}
        >
          {words}
        </button>
      ) : (
        <p
          title={text === task.title ? task.body || undefined : undefined}
          className={`${TEXT} ${done ? "text-content/35 line-through" : "text-content/85"}`}
        >
          {words}
        </p>
      )}
      {!done ? (
        <button
          type="button"
          className={PANEL_ICON_BUTTON}
          aria-label={`${chatAction.label}: ${task.title}`}
          title={added ? "Added to the message. Click to add it again" : chatAction.title}
          onClick={onAddToChat}
        >
          {added ? (
            <Check aria-hidden className="size-3.5 text-accent" strokeWidth={2} />
          ) : (
            <MessageSquarePlus aria-hidden className="size-3.5" strokeWidth={1.75} />
          )}
        </button>
      ) : null}
    </li>
  );
}

function GroupLabel({
  icon: Icon,
  tone,
  children,
}: {
  icon: IconComponent;
  tone: string;
  children: string;
}): ReactElement {
  return (
    <p className={`flex items-center gap-1.5 px-2 pb-0.5 pt-1 text-[11px] ${tone}`}>
      <Icon aria-hidden className="size-3" strokeWidth={1.75} />
      {children}
    </p>
  );
}

/**
 * Fork (L-588): what still needs the user's own eyes. Items from replies come
 * by themselves; the user's own lines sit in a group of their own.
 */
export function ChecksSection({
  chat,
  scope,
  tasks,
  cancelEdit,
  onLeave,
}: {
  chat: Chat;
  scope: ChecksScope;
  tasks: LiveList<Task>;
  /** Set while a note is being changed, so Escape stops that before it closes the panel. */
  cancelEdit: RefObject<(() => void) | null>;
  /** Another chat is about to open, so the panel gets out of the way. */
  onLeave: () => void;
}): ReactElement {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const { replies, notes } = checkGroups(tasks.items, chat, scope, ticked);
  const open = [...replies, ...notes].filter((task) => !isDone(task));

  const attempt = async (work: () => Promise<unknown>): Promise<boolean> => {
    setProblem("");
    try {
      await work();
      return true;
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : String(reason));
      return false;
    }
  };

  const setDone = async (list: readonly Task[], done: boolean): Promise<void> => {
    setTicked((now) => new Set([...now, ...list.map((task) => task.id)]));
    await attempt(async () => {
      for (const task of list) {
        const saved = await setCheckDone(task.id, done);
        tasks.patch(saved, (other) => other.id === saved.id);
      }
    });
  };

  const add = async (): Promise<void> => {
    const line = text.trim();
    if (!line || saving) return;
    setSaving(true);
    const saved = await attempt(() => addOwnNote(chat, line));
    setSaving(false);
    if (saved) setText("");
    input.current?.focus();
  };

  const editingId = editing?.id ?? null;
  useEffect(() => {
    cancelEdit.current = editingId === null ? null : () => setEditing(null);
    return () => {
      cancelEdit.current = null;
    };
  }, [cancelEdit, editingId]);

  const saveEdit = async (): Promise<void> => {
    if (!editing?.text.trim()) return;
    const { id, text: changed } = editing;
    const saved = await attempt(async () => {
      const next = await editOwnNote(id, changed);
      tasks.patch(next, (other) => other.id === next.id);
    });
    if (saved) setEditing((now) => (now?.id === id ? null : now));
  };

  const closeInput = (): void => {
    setAdding(false);
    setText("");
  };

  /** The panel stays open, so several items can go into one message. */
  const addToChat = (task: Task, own: boolean): void => {
    const target = own ? chat.id : (task.sourceSessionId ?? chat.id);
    requestCheckReply(target, own ? checkText(task) : doesNotWorkText(task.title));
    if (target === chat.id) {
      setAdded((now) => new Set(now).add(task.id));
      return;
    }
    onLeave();
    window.dispatchEvent(new CustomEvent(OPEN_NOTIFICATION_SESSION_EVENT, { detail: target }));
  };

  const row = (task: Task, own: boolean): ReactElement => {
    if (editing?.id === task.id)
      return (
        <li key={task.id} className="px-2 py-1">
          <NoteBox
            label="Edit note"
            value={editing.text}
            onChange={(next) => setEditing({ id: task.id, text: next })}
            onSave={() => void saveEdit()}
          />
        </li>
      );
    const otherChat = task.sourceSessionId !== chat.id;
    return (
      <CheckRow
        key={task.id}
        task={task}
        otherChat={otherChat}
        added={added.has(task.id)}
        chatAction={
          own
            ? { label: "Add to chat", title: "Add this note to your message" }
            : {
                label: "Doesn’t work",
                title: otherChat
                  ? "Doesn’t work: open that chat and write about it"
                  : "Doesn’t work: add it to your message",
              }
        }
        onDone={(done) => void setDone([task], done)}
        onAddToChat={() => addToChat(task, own)}
        onEdit={own ? () => setEditing({ id: task.id, text: checkText(task) }) : undefined}
      />
    );
  };

  return (
    <PanelSection
      title="To check"
      count={open.length}
      actions={
        <>
          {open.length > 1 ? (
            <PanelTextButton
              icon={CheckCheck}
              title="Tick everything in this list"
              onClick={() => void setDone(open, true)}
            >
              Tick all
            </PanelTextButton>
          ) : null}
          <PanelTextButton
            icon={Plus}
            expanded={adding}
            title="Add your own note"
            onClick={() => (adding ? closeInput() : setAdding(true))}
          >
            Add
          </PanelTextButton>
        </>
      }
    >
      <RevealHeight open={adding}>
        <div className="px-2 pb-1.5 pt-1">
          <NoteBox
            inputRef={input}
            label="Your own note"
            placeholder="Something to check or keep in mind. Enter saves, Shift+Enter starts a new line"
            value={text}
            onChange={setText}
            onSave={() => void add()}
          />
        </div>
      </RevealHeight>
      {problem || tasks.error ? <PanelProblem>{problem || tasks.error}</PanelProblem> : null}
      {notes.length > 0 ? (
        <>
          <GroupLabel icon={PenLine} tone="text-accent">
            My notes
          </GroupLabel>
          <ul>{notes.map((task) => row(task, true))}</ul>
        </>
      ) : null}
      {replies.length > 0 ? (
        <>
          <GroupLabel icon={Sparkles} tone="text-content/45">
            From replies
          </GroupLabel>
          <ul>{replies.map((task) => row(task, false))}</ul>
        </>
      ) : null}
      {notes.length + replies.length === 0 && !tasks.loading ? (
        <PanelEmpty>
          Nothing to check. Steps a reply asks you to test come here by themselves; Add is for your
          own.
        </PanelEmpty>
      ) : null}
    </PanelSection>
  );
}
