import { useRef, useState, type ReactElement } from "react";
import { Check, CheckCheck, MessageSquare, PenLine, Plus, Sparkles } from "../../../shared/ui/icons";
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

const isDone = (task: Task): boolean => task.archivedAt !== undefined;

function CheckRow({
  task,
  otherChat,
  onDone,
  onDoesNotWork,
}: {
  task: Task;
  otherChat: boolean;
  onDone: (done: boolean) => void;
  onDoesNotWork?: () => void;
}): ReactElement {
  const done = isDone(task);
  const text = checkText(task);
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
      <p
        title={text === task.title ? task.body || undefined : undefined}
        className={`min-w-0 flex-1 whitespace-pre-wrap break-words py-[3px] text-[12.5px] leading-snug ${
          done ? "text-content/35 line-through" : "text-content/85"
        }`}
      >
        {text}
        {otherChat ? <span className="text-[11px] text-content/40"> · another chat</span> : null}
      </p>
      {onDoesNotWork && !done ? (
        <button
          type="button"
          className={PANEL_ICON_BUTTON}
          aria-label={`Doesn’t work: ${task.title}`}
          title={otherChat ? "Doesn’t work: open that chat and write about it" : "Doesn’t work: write about it"}
          onClick={onDoesNotWork}
        >
          <MessageSquare aria-hidden className="size-3.5" strokeWidth={1.75} />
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
  onLeave,
}: {
  chat: Chat;
  scope: ChecksScope;
  tasks: LiveList<Task>;
  /** The composer is about to get text, so the panel gets out of the way. */
  onLeave: () => void;
}): ReactElement {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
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

  const closeInput = (): void => {
    setAdding(false);
    setText("");
  };

  const doesNotWork = (task: Task): void => {
    const target = task.sourceSessionId ?? chat.id;
    requestCheckReply(target, doesNotWorkText(task.title));
    onLeave();
    if (target !== chat.id)
      window.dispatchEvent(new CustomEvent(OPEN_NOTIFICATION_SESSION_EVENT, { detail: target }));
  };

  const row = (task: Task, own: boolean): ReactElement => (
    <CheckRow
      key={task.id}
      task={task}
      otherChat={task.sourceSessionId !== chat.id}
      onDone={(done) => void setDone([task], done)}
      onDoesNotWork={own ? undefined : () => doesNotWork(task)}
    />
  );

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
          <textarea
            ref={input}
            rows={1}
            autoFocus
            maxLength={OWN_NOTE_MAX}
            className={`${PANEL_INPUT} field-sizing-content block max-h-48 resize-none`}
            aria-label="Your own note"
            placeholder="Something to check or keep in mind. Enter saves, Shift+Enter starts a new line"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              void add();
            }}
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
