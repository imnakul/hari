import { IS_WINDOWS } from "../../../platform/tauri/platform";

const POWERSHELL_LANGUAGES = new Set(["powershell", "pwsh", "ps1", "ps"]);

/** Fork (L-600): a code block a new Hari terminal can run as it is. */
export function isRunnableCode(language: string): boolean {
  return IS_WINDOWS && POWERSHELL_LANGUAGES.has(language.toLowerCase());
}

/**
 * What to type into PowerShell to run `code`. Several lines go inside
 * `. { … }`: PowerShell then waits for the closing brace and runs them as one
 * script, so an `else` on its own line works and a program that reads input
 * can't take the next command. The dot keeps their variables in the shell.
 */
export function powerShellInput(code: string): string {
  const text = code
    .replace(/\r\n?/g, "\n")
    // A typed Tab asks PowerShell to complete the word.
    .replace(/\t/g, "    ")
    // Any other control character would act as a key press.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, "")
    .trim();
  if (!text) return "";
  if (!text.includes("\n")) return `${text}\r`;
  return `. {\r${text.replace(/\n/g, "\r")}\r}\r`;
}
