import type { FollowedItem } from "./followItem";

/** Fork (L-589): a followed item to show beside the chat it was clicked in. */
export type OpenFollowed = { item: FollowedItem; sessionId: string };

const OPEN_EVENT = "hari:open-followed";

export function openFollowedBeside(request: OpenFollowed): void {
  window.dispatchEvent(new CustomEvent<OpenFollowed>(OPEN_EVENT, { detail: request }));
}

export function subscribeOpenFollowed(onOpen: (request: OpenFollowed) => void): () => void {
  const listener = (event: Event): void => onOpen((event as CustomEvent<OpenFollowed>).detail);
  window.addEventListener(OPEN_EVENT, listener);
  return () => window.removeEventListener(OPEN_EVENT, listener);
}
