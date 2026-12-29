/**
 * Fork (L-588): finds the "please check these" list in a finished reply. Pure
 * text work: the agent is told nothing and no tokens are spent.
 */

export type FoundCheck = {
  /** One plain line for the list. */
  title: string;
  /** The item as it was written, when it says more than the title. */
  body: string;
};

/** More than this from one reply is a report, not a checklist. */
export const MAX_CHECKS_PER_REPLY = 8;
const MAX_HEADING = 110;
const MAX_TITLE = 160;

const VERB = "(?:check|try|test|verify|confirm)";
const WHERE = "(?:by hand|on|in|after|once|when|before|yourself|manually)";

/** Headings that hand something to the user. Anchored at the start on purpose. */
const HEADINGS: readonly RegExp[] = [
  // "Please check:", "Please try these, in dark mode:", "Please check on the desktop:"
  new RegExp(`^please (?:also )?${VERB}(?: (?:it|this|these|them|the following|${WHERE}\\b.*))?(?:, (?:in|on|with|for|from|please)\\b.*)?$`),
  // "To check in the app", "Still to check by hand:", "What to check:", "For you to test:"
  new RegExp(`^(?:(?:still|things|what|for you|left|next) )?to ${VERB}(?: (?:it|this|these|${WHERE}\\b.*))?(?:, (?:in|on|with|for|from|please)\\b.*)?$`),
  // "What you can check now (JS only):"
  new RegExp(`^(?:what|things) you (?:can|should) ${VERB}\\b.*$`),
  // "Check by hand:", "Check on your PC and phone:", "Try it", "Try these"
  new RegExp(`^${VERB} (?:by hand|on (?:the|your)|in (?:the|your)|after|once|it|this|these)\\b.*$`),
  // "Manual check:", "Phone check (reloads over Metro):", "Desktop checklist"
  /^(?:manual|phone|desktop|mobile|quick|your) (?:checks?|checklist|tests?)(?: (?:for you|on|in|after)\b.*)?$/,
  // "How to test it"
  new RegExp(`^how to ${VERB}(?: (?:it|this))?$`),
  // "After installing, check:"
  new RegExp(`^(?:after|once|when) [^.:]{2,60}, (?:please )?${VERB}(?: (?:it|this|these))?$`),
];

/** "please check these facts", "files to check": about the work, not the app. */
const NOT_FOR_USER = /\b(?:facts?|sources?|grammar|spelling)\b/;

const LIST_ITEM = /^(\s*)(?:[-*+•]|\d{1,2}[.)])\s+(.*)$/;
const FENCE = /^\s*(?:```|~~~)/;

/** Markdown marks removed, spaces joined. Link text is kept, the address is not. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|\s)[*_]([^*_\s][^*_]*)[*_](?=\s|[.,;:!?)]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** The heading's words when a line stands on its own as one, else null. */
function headingText(line: string): string | null {
  const text = line.trim().replace(/^[-*+]\s+(?=\S)/, "");
  if (!text || text.length > MAX_HEADING) return null;
  const hashed = /^#{1,6}\s+(.*?)\s*#*$/.exec(text)?.[1];
  const bold = /^\*\*(.+?)\*\*\s*:?$/.exec(text)?.[1];
  const colon = text.endsWith(":") ? text : undefined;
  const raw = hashed ?? bold ?? colon;
  if (raw === undefined) return null;
  return plainText(raw)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[:.!?\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function isCheckHeading(line: string): boolean {
  const text = headingText(line);
  if (!text || NOT_FOR_USER.test(text)) return false;
  return HEADINGS.some((pattern) => pattern.test(text));
}

function isAnyHeading(line: string): boolean {
  const text = line.trim();
  return /^#{1,6}\s/.test(text) || /^\*\*[^*]+\*\*\s*:?$/.test(text);
}

function clip(text: string): string {
  if (text.length <= MAX_TITLE) return text;
  const cut = text.slice(0, MAX_TITLE - 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > MAX_TITLE / 2 ? space : cut.length).trimEnd()}…`;
}

function toCheck(lines: readonly string[]): FoundCheck | null {
  const written = lines.join("\n").trim();
  const first = written.replace(/^\[ \]\s*/, "");
  // "[x] done" is a step already ticked off by the agent.
  if (/^\[[xX]\]/.test(written)) return null;
  const plain = plainText(first);
  if (!plain) return null;
  const title = clip(plain);
  return { title, body: title === first ? "" : first };
}

/** The items under one heading, starting after it. */
function itemsAfter(lines: readonly string[], start: number, headingIndent: number): FoundCheck[] {
  const found: FoundCheck[] = [];
  let current: string[] | null = null;
  let indent: number | null = null;
  let fenced = false;
  const close = (): void => {
    const item = current && toCheck(current);
    if (item) found.push(item);
    current = null;
  };
  let index = start;
  for (; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (FENCE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced || !line.trim()) continue;
    const item = LIST_ITEM.exec(line);
    if (item) {
      const depth = item[1]!.length;
      if (depth < headingIndent) break;
      if (indent === null) indent = depth;
      if (depth < indent) break;
      if (depth <= indent + 1) {
        close();
        // A list item that is itself the next heading ends this list.
        if (isCheckHeading(line)) break;
        current = [item[2]!.trim()];
      } else if (current) current.push(line.trim());
      continue;
    }
    // Text indented under an item belongs to it; anything else ends the list.
    if (current && /^\s{2,}/.test(line)) {
      current.push(line.trim());
      continue;
    }
    if (indent !== null || isAnyHeading(line)) break;
    // No list: one short paragraph is one thing to check.
    const paragraph: string[] = [];
    while (index < lines.length && lines[index]!.trim() && !LIST_ITEM.test(lines[index]!)) {
      paragraph.push(lines[index]!.trim());
      index += 1;
    }
    // "Do these on the phone:" introduces the list that follows.
    if (paragraph.at(-1)?.endsWith(":")) {
      index -= 1;
      continue;
    }
    const only = toCheck([paragraph.join(" ")]);
    return only && paragraph.join(" ").length <= 400 ? [only] : [];
  }
  close();
  return found;
}

/** Two items that say the same thing, whatever their case or punctuation. */
export function checkKey(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Everything a reply asks the user to check, in order, without repeats. */
export function parseChecks(reply: string): FoundCheck[] {
  const lines = reply.replace(/\r\n/g, "\n").split("\n");
  const found = new Map<string, FoundCheck>();
  let fenced = false;
  lines.forEach((line, index) => {
    if (FENCE.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced || !isCheckHeading(line)) return;
    const headingIndent = /^\s*/.exec(line)![0].length;
    for (const item of itemsAfter(lines, index + 1, headingIndent)) {
      const key = checkKey(item.title);
      if (key && !found.has(key)) found.set(key, item);
    }
  });
  return [...found.values()].slice(0, MAX_CHECKS_PER_REPLY);
}
