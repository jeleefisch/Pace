import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

function safeFileName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function downloadText(name, text, {
  safety = false,
  mimeType = "application/json",
  shareTitle = "Pace backup",
  shareText = name,
  shareDialogTitle = "Save or share Pace data",
} = {}) {
  if (Capacitor.isNativePlatform()) {
    try {
      const result = await Filesystem.writeFile({
        path: safeFileName(name),
        data: text,
        directory: Directory.Documents,
        encoding: "utf8",
        recursive: true,
      });
      try {
        await Share.share({
          title: shareTitle,
          text: shareText,
          url: result.uri,
          dialogTitle: shareDialogTitle,
        });
      } catch {
        // The file is already safely written to Documents even if sharing is dismissed.
      }
      return true;
    } catch {
      return false;
    }
  }

  if (!safety && typeof navigator !== "undefined" && typeof File !== "undefined" &&
    typeof navigator.share === "function") {
    try {
      const file = new File([text], safeFileName(name), { type: mimeType });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: shareTitle, text: shareText });
        return true;
      }
    } catch {
      // Sharing can be dismissed or unavailable; continue with a regular download.
    }
  }

  if (safety) {
    try {
      if (!window.showSaveFilePicker) return false;
      const handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: shareTitle, accept: { [mimeType]: [`.${name.split(".").pop()}`] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(new Blob([text], { type: mimeType }));
      await writable.close();
      return true;
    } catch {
      return false;
    }
  }

  try {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
