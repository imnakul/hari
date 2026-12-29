import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { resolveWorkspaceFileReference } from "../../../shared/lib/paths";
import { knownReplyFile, locateReplyFile } from "../model/replyPaths";
import { ImagePathHoverPreview } from "./ChatHoverPreviews";
import { LocalMedia } from "./LocalMedia";

/** Fork (L-586): how this reply previews the image files it names. */
export type ReplyImagesValue = {
  hover: boolean;
  /** Images show in place; only once the reply has finished. */
  cards: boolean;
  /** "Show more" was pressed in this reply. */
  all: boolean;
  showAll: () => void;
  /** Other places the reply says a file could be. */
  places: (path: string) => string[];
};

export const ReplyImagesContext = createContext<ReplyImagesValue>({
  hover: false,
  cards: false,
  all: false,
  showAll: () => {},
  places: () => [],
});

/** Where the file is, or null while looking and when it is nowhere. */
function useReplyFile(path: string | null): string | null {
  const { places } = useContext(ReplyImagesContext);
  const [found, setFound] = useState<{ path: string; at: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void locateReplyFile(path, places(path)).then((at) => {
      if (!cancelled) setFound({ path, at });
    });
    return () => {
      cancelled = true;
    };
  }, [path, places]);
  if (!path) return null;
  return found?.path === path ? found.at : knownReplyFile(path, places(path));
}

/** An image or video the reply links to, also looked for in the folders it names. */
export function ReplyMedia({ path, ...props }: ComponentProps<typeof LocalMedia>) {
  const { places } = useContext(ReplyImagesContext);
  const at = useReplyFile(places(path).length ? path : null);
  return <LocalMedia {...props} path={at ?? path} />;
}

/** The image a reply names, with the name under it; only the name when there is no such image. */
export function ReplyImageCard({
  path,
  name,
  place,
  rest,
  onOpen,
  children,
}: {
  path: string;
  name: string;
  /** "cell" in a table, "below" under its sentence, "" on its own line. */
  place: string;
  /** Waits for "Show more". */
  rest: boolean;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const { all } = useContext(ReplyImagesContext);
  const at = useReplyFile(rest && !all ? null : path);
  const below = place === "below";
  if (!at) return below ? null : <ReplyImageHover path={path}>{children}</ReplyImageHover>;
  const image = (
    <LocalMedia
      path={at}
      label={name}
      onOpen={onOpen}
      fallback={null}
      small={place === "cell"}
    />
  );
  if (below) return image;
  return (
    <span className="inline-flex max-w-full flex-col items-start align-top" data-reply-image={name}>
      {image}
      {children}
    </span>
  );
}

export function ReplyImageHover({ path, children }: { path: string; children: ReactNode }) {
  const { hover, places } = useContext(ReplyImagesContext);
  if (!hover) return <>{children}</>;
  return (
    <ImagePathHoverPreview path={path} places={places}>
      {children}
    </ImagePathHoverPreview>
  );
}

/** "Show 37 more images" after a table or list; counts only images that exist. */
export function ReplyImagesMore({ names, cwd }: { names: string; cwd?: string }) {
  const { cards, all, showAll, places } = useContext(ReplyImagesContext);
  const [count, setCount] = useState(0);
  const waiting = cards && !all;
  useEffect(() => {
    if (!waiting) return;
    let cancelled = false;
    const paths = names
      .split("\n")
      .map((name) => resolveWorkspaceFileReference(name, cwd)?.path)
      .filter((path): path is string => !!path);
    void Promise.all(paths.map((path) => locateReplyFile(path, places(path)))).then((found) => {
      if (!cancelled) setCount(found.filter(Boolean).length);
    });
    return () => {
      cancelled = true;
    };
  }, [waiting, names, cwd, places]);
  if (!waiting || count === 0) return null;
  return (
    <button
      type="button"
      onClick={showAll}
      className="mt-2 h-7 rounded-md bg-content/8 px-2.5 font-sans text-xs text-content transition-[background-color,transform] duration-150 ease-out hover:bg-content/12 active:scale-96 focus-visible:outline-2 focus-visible:outline-accent motion-reduce:transition-none"
    >
      {count === 1 ? "Show 1 more image" : `Show ${count} more images`}
    </button>
  );
}
