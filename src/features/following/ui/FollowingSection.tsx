import { useEffect, useId, useState, type ReactElement } from "react";
import { ExternalLink, Plus, Wrench, X, Zap } from "../../../shared/ui/icons";
import { RevealHeight } from "../../../shared/ui/RevealHeight";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { ChecksScope } from "../../checks/model/checkItems";
import { parseFollowInput } from "../model/detectFollow";
import { setAutoProject, useAutoProject } from "../model/followAuto";
import { checkFollowed, followCandidates, type FollowCandidate } from "../model/followCheck";
import { followedFor, followId, followName, type FollowedItem, type FollowTarget } from "../model/followItem";
import { canFix, fixLine, isFixOn, withFix, withFixAgain } from "../model/followFix";
import { fixFollowed, follow, patchFollowed, unfollow, useFollowedItems } from "../model/followStore";
import { openFollowedBeside } from "../model/openFollowed";
import {
  PANEL_ICON_BUTTON,
  PANEL_INPUT,
  PanelEmpty,
  PanelProblem,
  PanelSection,
  PanelTextButton,
} from "../../checks/ui/panelParts";
import { FollowStateIcon, followStateLabel } from "./FollowStateIcon";

type Chat = { id: string; cwd: string };

/** Fork (L-608): whether the chat is woken to fix this pull request; after the limit, a new go. */
function FixButton({ item, on, name }: { item: FollowedItem; on: boolean; name: string }): ReactElement {
  const stopped = on && item.fix?.stopped !== undefined;
  const title = stopped
    ? "The chat no longer fixes this by itself. Click to let it try again."
    : on
      ? "The chat is woken to fix failed checks, conflicts and new comments, and pushes by itself. Click to stop."
      : "Let the chat fix failed checks, conflicts and new comments, and push, by itself";
  return (
    <button
      type="button"
      className={`${PANEL_ICON_BUTTON} ${stopped ? "text-amber-500!" : on ? "bg-accent/15 text-accent!" : ""}`}
      aria-label={stopped ? `Let the chat try ${name} again` : `Fix ${name} by itself`}
      aria-pressed={stopped ? undefined : on}
      title={title}
      onClick={() => patchFollowed(item.id, (now) => (stopped ? withFixAgain(now) : withFix(now, !on)))}
    >
      <Wrench aria-hidden className="size-3.5" strokeWidth={1.75} />
    </button>
  );
}

function FollowRow({ item, onOpen }: { item: FollowedItem; onOpen: () => void }): ReactElement {
  const name = followName(item.target);
  const fixing = isFixOn(item, fixFollowed.use() === "on");
  const review =
    item.review === "approved" ? "Approved" : item.review === "changes" ? "Changes requested" : "";
  const ended = item.state === "merged" || item.state === "closed";
  const line = [
    item.draft ? "Draft" : "",
    (!ended && item.detail) || followStateLabel(item.state),
    review,
    fixing ? fixLine(item.fix) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="flex items-center gap-2 rounded-md py-1 pl-2 pr-1 hover:bg-content/5">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 rounded text-left focus-visible:outline focus-visible:outline-1 focus-visible:outline-content/50"
        onClick={onOpen}
      >
        <FollowStateIcon state={item.state} />
        <span className="min-w-0 flex-1">
          <span
            className="block truncate text-[12.5px] leading-snug text-content/85"
            title={item.title}
          >
            {item.title === name ? name : `${name} ${item.title}`}
          </span>
          <span
            className={`block truncate text-[11px] ${item.problem ? "text-amber-500" : "text-content/45"}`}
            title={item.problem ?? line}
          >
            {item.problem ? `Couldn’t check: ${item.problem}` : line}
          </span>
        </span>
      </button>
      {canFix(item) ? <FixButton item={item} on={fixing} name={name} /> : null}
      <button
        type="button"
        className={PANEL_ICON_BUTTON}
        aria-label={`Open ${name} on GitHub`}
        title="Open on GitHub"
        onClick={() => void openUrl(item.url)}
      >
        <ExternalLink aria-hidden className="size-3.5" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className={PANEL_ICON_BUTTON}
        aria-label={`Stop following ${name}`}
        title="Stop following"
        onClick={() => unfollow(item.id)}
      >
        <X aria-hidden className="size-3.5" strokeWidth={1.75} />
      </button>
    </li>
  );
}

/** What can be followed: the project's open pull requests and running builds. */
function FollowPicker({
  chat,
  followed,
  onFollow,
}: {
  chat: Chat;
  followed: ReadonlySet<string>;
  onFollow: (target: FollowTarget, about?: { title: string; url: string }) => void;
}): ReactElement {
  const [found, setFound] = useState<{ repo: string; items: FollowCandidate[] } | null>(null);
  const [problem, setProblem] = useState("");
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  const wrongId = useId();

  useEffect(() => {
    let left = false;
    followCandidates(chat.cwd)
      .then((next) => {
        if (!left) setFound({ ...next, items: next.items.filter((item) => !item.ended) });
      })
      .catch((reason: unknown) => {
        if (!left) setProblem(String(reason));
      });
    return () => {
      left = true;
    };
  }, [chat.cwd]);

  const severalRepos = new Set(found?.items.map((item) => item.target.repo)).size > 1;
  const open = found?.items.filter((item) => !followed.has(followId(item.target))) ?? [];
  const submit = (): void => {
    // A bare number is most likely one of those listed, whichever of the
    // project's repositories it is from.
    const listed = found?.items.filter(
      ({ target }) => target.kind === "pr" && `${target.number}` === text.trim().replace(/^#/, ""),
    );
    const target =
      listed?.length === 1 ? listed[0].target : parseFollowInput(text, found?.repo ?? null);
    setWrong(!target);
    if (!target) return;
    onFollow(target);
    setText("");
  };

  return (
    <div className="flex flex-col gap-1 px-2 pb-2 pt-1">
      <input
        type="text"
        className={PANEL_INPUT}
        aria-label="Pull request or build to follow"
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? wrongId : undefined}
        placeholder="Paste a GitHub link, #number or tag, then Enter"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setWrong(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing || !text.trim()) return;
          event.preventDefault();
          submit();
        }}
      />
      {wrong ? (
        <PanelProblem id={wrongId}>
          That isn’t a pull request, a build link or a tag of this project.
        </PanelProblem>
      ) : null}
      {problem ? (
        <PanelProblem>{problem}</PanelProblem>
      ) : !found ? (
        <div aria-busy="true" aria-label="Loading pull requests and builds" className="flex flex-col gap-1.5 py-1">
          <span className="h-5 animate-pulse rounded bg-content/5" />
          <span className="h-5 w-4/5 animate-pulse rounded bg-content/5" />
        </div>
      ) : open.length === 0 ? (
        <PanelEmpty>No other open pull requests or running builds here.</PanelEmpty>
      ) : (
        <ul className="flex flex-col">
          {open.map((item) => (
            <li key={followId(item.target)}>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] text-content/75 hover:bg-content/5 hover:text-content"
                onClick={() => onFollow(item.target, item)}
              >
                <Plus aria-hidden className="size-3.5 shrink-0 text-content/45" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate">
                  {item.target.kind === "pr" ? `${followName(item.target)} ` : ""}
                  {item.title}
                </span>
                {item.draft || severalRepos ? (
                  <span className="max-w-[40%] shrink-0 truncate text-[11px] text-content/45">
                    {[severalRepos ? item.target.repo.split("/")[1] : "", item.draft ? "Draft" : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Fork (L-589): the pull requests and builds Hari watches for the user. */
export function FollowingSection({
  chat,
  scope,
  onLeave,
}: {
  chat: Chat;
  scope: ChecksScope;
  /** Called when an item opens beside the chat, so the list gets out of the way. */
  onLeave: () => void;
}): ReactElement {
  const all = useFollowedItems();
  const auto = useAutoProject(chat.cwd);
  const [picking, setPicking] = useState(false);
  const items = followedFor(all, chat, scope);
  const elsewhere = scope === "session" ? all.length - items.length : 0;

  const start = (target: FollowTarget, about?: { title: string; url: string }): void => {
    const item = follow(target, { cwd: chat.cwd, sessionId: chat.id, ...about });
    void checkFollowed(item.id, item.target, true);
  };

  return (
    <PanelSection
      title="Following"
      count={items.length}
      actions={
        <>
          <PanelTextButton
            icon={Zap}
            pressed={auto !== undefined}
            title={
              auto
                ? "New pull requests and builds of this project are followed by themselves. Click to stop."
                : "Follow every new pull request and build of this project by itself"
            }
            onClick={() => setAutoProject(chat.cwd, !auto)}
          >
            Auto
          </PanelTextButton>
          <PanelTextButton
            icon={Plus}
            expanded={picking}
            title="Follow a pull request or build"
            onClick={() => setPicking((now) => !now)}
          >
            Follow
          </PanelTextButton>
        </>
      }
    >
      <RevealHeight open={picking}>
        <FollowPicker
          chat={chat}
          followed={new Set(all.map((item) => item.id))}
          onFollow={start}
        />
      </RevealHeight>
      {auto?.problem ? (
        <PanelProblem>Auto couldn’t look for new ones: {auto.problem}</PanelProblem>
      ) : null}
      {items.length > 0 ? (
        <ul className="flex flex-col">
          {items.map((item) => (
            <FollowRow
              key={item.id}
              item={item}
              onOpen={() => {
                openFollowedBeside({ item, sessionId: chat.id });
                onLeave();
              }}
            />
          ))}
        </ul>
      ) : picking ? null : (
        <PanelEmpty>
          {elsewhere > 0
            ? `Nothing from this chat. ${elsewhere} followed from other chats.`
            : auto
              ? "New pull requests and builds of this project show up here by themselves."
              : "Pull requests and releases this chat makes show up here by themselves."}
        </PanelEmpty>
      )}
    </PanelSection>
  );
}
