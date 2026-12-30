import { describe, expect, it, vi } from "vitest";
import { isRunnableCode, powerShellInput } from "./runCommand";

vi.mock("../../../platform/tauri/platform", async (original) => ({
  ...(await original<object>()),
  IS_WINDOWS: true,
}));

describe("PowerShell blocks (L-600)", () => {
  it("runs PowerShell only", () => {
    expect(["powershell", "PowerShell", "pwsh", "ps1"].every(isRunnableCode)).toBe(true);
    expect(["bash", "cmd", "json", "text", ""].some(isRunnableCode)).toBe(false);
  });

  it("types one line as it is", () => {
    expect(powerShellInput("npm test\n")).toBe("npm test\r");
  });

  it("runs several lines as one script", () => {
    expect(powerShellInput("if ($a) {\r\n\t1\r\n}\r\nelse { 2 }\r\n")).toBe(
      ". {\rif ($a) {\r    1\r}\relse { 2 }\r}\r",
    );
  });

  it("drops characters that would act as key presses", () => {
    expect(powerShellInput("echo\u001b[A hi\u0003")).toBe("echo[A hi\r");
    expect(powerShellInput(" \u001b\n")).toBe("");
  });
});
