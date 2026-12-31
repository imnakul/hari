import type { FollowWake, WakeResult } from "./followFix";

/**
 * Fork (L-608): one window looks GitHub up, but the chat may be open in another
 * one. That window sends the message, so two windows never run one chat.
 */

const CHANNEL = "hari.follow-wake";
/** A window in the background answers late. */
const CLAIM_MS = 1_500;
const DONE_MS = 20_000;

type Message =
  | { type: "ask"; id: string; wake: FollowWake }
  | { type: "claim"; id: string }
  | { type: "done"; id: string; result: WakeResult };

export type ChatWaker = {
  /** Whether the chat is loaded in this window. */
  has: (sessionId: string) => boolean;
  wake: (wake: FollowWake) => Promise<WakeResult>;
};

/** Answers other windows for the chats loaded here. */
export function answerWakes(waker: ChatWaker): () => void {
  if (typeof BroadcastChannel === "undefined") return () => undefined;
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<Message>): void => {
    if (data.type !== "ask" || !waker.has(data.wake.sessionId)) return;
    const { id } = data;
    channel.postMessage({ type: "claim", id } satisfies Message);
    waker
      .wake(data.wake)
      .catch((): WakeResult => "busy")
      .then((result) => channel.postMessage({ type: "done", id, result } satisfies Message));
  };
  return () => channel.close();
}

function askOthers(wake: FollowWake): Promise<WakeResult | null> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new BroadcastChannel(CHANNEL);
    const id = crypto.randomUUID();
    const finish = (result: WakeResult | null): void => {
      clearTimeout(timer);
      channel.close();
      resolve(result);
    };
    let timer = setTimeout(() => finish(null), CLAIM_MS);
    channel.onmessage = ({ data }: MessageEvent<Message>): void => {
      if (data.type === "ask" || data.id !== id) return;
      if (data.type === "done") return finish(data.result);
      clearTimeout(timer);
      // Taken but never finished: leave it for the next look.
      timer = setTimeout(() => finish("busy"), DONE_MS);
    };
    channel.postMessage({ type: "ask", id, wake } satisfies Message);
  });
}

export async function wakeWhereOpen(wake: FollowWake, here: ChatWaker): Promise<WakeResult> {
  if (here.has(wake.sessionId)) return here.wake(wake);
  return (await askOthers(wake)) ?? here.wake(wake);
}
