import type { Element, ElementContent, Root } from "hast";
import { isImagePath } from "../../files/model/filePreview";

/*
 * Fork (L-586): with Image previews set to Always, an image file named in a
 * finished reply shows as the image.
 * - In a table cell, or on a line with only a short label, it shows in its own
 *   place with the name under it (`data-image-card`, "cell" in a table).
 * - Inside a sentence the name stays, and the images go under the line as
 *   copies marked `data-image-card="below"`.
 * A block's images past the first few wait behind `image-more`.
 */

const CELL_TAGS = new Set(["td", "th"]);
const LINE_TAGS = new Set(["p", "li", "td", "th"]);
/** A line ends where a nested list or paragraph starts. */
const BLOCK_TAGS = new Set(["p", "ul", "ol", "div", "pre", "blockquote", "table"]);
/** Words beside an image's name that still read as its label. */
const LABEL_CHARS = 48;
/** Images one block (a table, a list, a paragraph) shows before "Show more". */
export const IMAGES_SHOWN = 6;
/** Streamdown redraws prose only when its position or class changes. */
const MARKED = "images-shown";

type Marked = { name: string; node: Element };

function textOf(node: ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(textOf).join("");
  return "";
}

/** The image file this inline code names, if it names one. */
export function imageName(text: string): string | null {
  const name = text.trim();
  return name && !/[\s*?<>{}$]/.test(name) && !name.includes("://") && isImagePath(name) ? name : null;
}

/** Image names on the line, and how many characters of other text it has. */
function scan(nodes: ElementContent[], images: Marked[] = []): { images: Marked[]; words: number } {
  let words = 0;
  for (const node of nodes) {
    if (node.type === "text")
      words += node.value.replace(/[\s,;:·|()-]+/g, " ").trim().length;
    if (node.type !== "element") continue;
    const name = node.tagName === "code" ? imageName(textOf(node)) : null;
    if (name) images.push({ name, node });
    else if (node.tagName === "code" || node.tagName === "a") words += textOf(node).length;
    else words += scan(node.children, images).words;
  }
  return { images, words };
}

function markLine(element: Element, found: Marked[]): void {
  const end = element.children.findIndex(
    (child) => child.type === "element" && BLOCK_TAGS.has(child.tagName),
  );
  const line = end < 0 ? element.children : element.children.slice(0, end);
  const { images, words } = scan(line);
  if (!images.length) return;
  if (words <= LABEL_CHARS) {
    const place = CELL_TAGS.has(element.tagName) ? "cell" : "";
    for (const image of images) {
      image.node.properties = { ...image.node.properties, dataImageCard: place };
      found.push(image);
    }
    return;
  }
  const names = [...new Set(images.map((image) => image.name))];
  const copies = names.map((name): Marked => ({
    name,
    node: {
      type: "element",
      tagName: "code",
      properties: { dataImageCard: "below" },
      children: [{ type: "text", value: name }],
    },
  }));
  found.push(...copies);
  element.children.splice(end < 0 ? element.children.length : end, 0, {
    type: "element",
    tagName: "span",
    properties: { className: ["flex", "flex-wrap", "gap-x-2"] },
    children: copies.map((copy) => copy.node),
  });
}

/** Marks every line under the node; true when something in it was marked. */
function visit(node: Root | Element, found: Marked[]): boolean {
  const before = found.length;
  for (const child of node.children) {
    if (child.type !== "element" || child.tagName === "pre") continue;
    const start = found.length;
    if (LINE_TAGS.has(child.tagName)) markLine(child, found);
    visit(child, found);
    if (found.length === start) continue;
    const className = child.properties?.className;
    const classes = Array.isArray(className) ? className : className ? [String(className)] : [];
    child.properties = { ...child.properties, className: [...classes, MARKED] };
  }
  return found.length > before;
}

export function rehypeSoleImages() {
  return (tree: Root): void => {
    const found: Marked[] = [];
    if (!visit(tree, found)) return;
    const rest = found.slice(IMAGES_SHOWN);
    if (!rest.length) return;
    for (const { node } of rest) node.properties = { ...node.properties, dataImageRest: "" };
    tree.children.push({
      type: "element",
      tagName: "image-more",
      properties: { dataNames: [...new Set(rest.map((image) => image.name))].join("\n") },
      children: [],
    });
  };
}
