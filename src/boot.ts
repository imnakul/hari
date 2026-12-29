// Fork (Hari, L-592): first, so storage is renamed before the check below reads it.
import "./platform/legacy/importLegacyStorage";
import { invoke } from "@tauri-apps/api/core";
import {
  keepSettingsBackedUp,
  needsRestore,
  replaceSettings,
  restoreSettings,
} from "./app/model/settingsBackup";

// Fork (L-591): settings must be back before any module in main.tsx reads
// them, so the app is loaded only after this check.
async function prepareSettings(): Promise<boolean> {
  try {
    // Fork (L-598): the first start after a backup was restored.
    if (await invoke<boolean>("cloud_backup_settings_restored")) {
      const restored = await invoke<unknown>("settings_backup_load");
      if (restored) replaceSettings(localStorage, restored);
      await invoke<void>("cloud_backup_settings_done");
      return true;
    }
    if (!needsRestore(localStorage)) return true;
    const backup = await invoke<unknown>("settings_backup_load");
    const count = restoreSettings(localStorage, backup);
    if (count > 0) console.info(`Restored ${count} settings from the copy`);
    return true;
  } catch (error) {
    // Not saving keeps the file as it is for the next start.
    console.warn("Couldn't restore settings from the copy", error);
    return false;
  }
}

void prepareSettings().then(async (ready) => {
  if (ready) {
    // Fork (L-597): before the sidebar reads the project list.
    const { restoreDroppedProjects } = await import(
      "./features/projects/model/projectLocation"
    );
    restoreDroppedProjects();
  }
  await import("./main");
  if (ready) {
    keepSettingsBackedUp(localStorage, (backup) =>
      invoke<void>("settings_backup_save", { backup }),
    );
  }
});
