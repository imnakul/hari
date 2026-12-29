import { describe, expect, it } from "vitest";
import { MAX_CHECKS_PER_REPLY, parseChecks } from "./parseChecks";

const titles = (text: string): string[] => parseChecks(text).map((item) => item.title);

describe("parseChecks", () => {
  // Headings taken from real replies.
  it.each([
    "**Please check on the desktop:**",
    "**Please check:**",
    "**To check in the app**",
    "**Please try**",
    "**To check after you rebuild:**",
    "**For you to check in the desktop app**",
    "## Try it",
    "**What to check:**",
    "**What you can check now (JS only):**",
    "**Still to check by hand:**",
    "**Check on your PC and phone:**",
    "**Phone check (reloads over Metro):**",
    "**Manual check:**",
    "**Check by hand:**",
    "To try it:",
    "**Please try these, in dark mode:**",
    "**To check once it's installed:**",
    "### Manual checks",
  ])("reads the list under %s", (heading) => {
    expect(titles(`Done.\n\n${heading}\n\n- Open a chat\n- Press the button\n\nBye.`)).toEqual([
      "Open a chat",
      "Press the button",
    ]);
  });

  it.each([
    "**please check these facts**",
    "**fact check**",
    "## files to check",
    "**teacher: test page**",
    "**what happens now when the same practice test…**",
    "**Tests**",
    "**Checks run:**",
    "I will check the following:",
  ])("ignores %s", (heading) => {
    expect(titles(`${heading}\n\n- One\n- Two`)).toEqual([]);
  });

  it("reads a list nested under a list-item heading, and stops where it ends", () => {
    expect(
      titles("- Built the thing\n- After installing, check:\n  - The panel opens\n  - It closes\n- Released"),
    ).toEqual(["The panel opens", "It closes"]);
  });

  it("strips markdown, keeps the written item, and joins details to their item", () => {
    expect(
      parseChecks("**Please check:**\n1. **Panel**: open `Checks` in [the app](https://a.b)\n   - with a long list\n2. Close it"),
    ).toEqual([
      {
        title: "Panel: open Checks in the app - with a long list",
        body: "**Panel**: open `Checks` in [the app](https://a.b)\n- with a long list",
      },
      { title: "Close it", body: "" },
    ]);
  });

  it("skips ticked boxes and code, and never repeats an item", () => {
    expect(
      titles("## Try it\n```\n- not this\n```\n- [x] done\n- [ ] Open it\n- open it.\n\n**Please check:**\n- Open it"),
    ).toEqual(["Open it"]);
  });

  it("takes one short paragraph when there is no list", () => {
    expect(titles("**Please check:**\nOpen the phone app\nand scroll.\n\nMore text.")).toEqual([
      "Open the phone app and scroll.",
    ]);
  });

  it("follows a line that introduces the list", () => {
    expect(titles("**Please check**\n\nOn the phone:\n\n- Open Learn")).toEqual(["Open Learn"]);
  });

  it("ignores a heading inside code and a heading with nothing under it", () => {
    expect(titles("```\n**Please check:**\n- One\n```")).toEqual([]);
    expect(titles("**Please check:**\n\n## Next\n- One")).toEqual([]);
  });

  it("keeps the list short", () => {
    const many = Array.from({ length: 20 }, (_, at) => `- Item ${at}`).join("\n");
    expect(parseChecks(`**Please check:**\n${many}`)).toHaveLength(MAX_CHECKS_PER_REPLY);
  });
});
