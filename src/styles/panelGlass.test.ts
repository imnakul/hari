import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8")
  .replace(/\r\n/g, "\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");

describe("panel glass (L-599)", () => {
  it("blurs panels by their own slider, with the standard property inside @supports", () => {
    expect(CSS).toContain(
      ".panel-glass-blur {\n  -webkit-backdrop-filter: blur(var(--panel-backdrop-blur));\n}",
    );
    expect(CSS).toMatch(
      /@supports \(backdrop-filter: blur\(0px\)\) \{\s*\.panel-glass-blur \{\s*backdrop-filter: blur\(var\(--panel-backdrop-blur\)\);/,
    );
  });

  it("has balanced braces", () => {
    expect(CSS.split("{").length).toBe(CSS.split("}").length);
  });
});
