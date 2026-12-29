import { storedChoice } from "../../../shared/lib/storedChoice";

/**
 * How chat replies preview the image files they name (fork, L-586). `hover`
 * shows a thumbnail when you point at the name; `always` shows the image itself.
 */
export type ImagePreviewMode = "off" | "hover" | "always";

export const IMAGE_PREVIEW_MODE_KEY = "monocode.imagePreviewMode";
export const IMAGE_PREVIEW_MODE_DEFAULT: ImagePreviewMode = "hover";

const mode = storedChoice<ImagePreviewMode>(
  IMAGE_PREVIEW_MODE_KEY,
  "monocode:imagepreviewmodechange",
  ["off", "hover", "always"],
  IMAGE_PREVIEW_MODE_DEFAULT,
);

export const loadImagePreviewMode = mode.load;
export const saveImagePreviewMode = mode.save;
export const useImagePreviewMode = mode.use;
