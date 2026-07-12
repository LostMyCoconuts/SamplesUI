import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";

// Browsers deliberately can't originate a real OS-level file drag (CF_HDROP)
// from web content — only a "virtual file" drag (IDataObject/CFSTR_FILECONTENTS),
// which apps like Cubase don't accept as a drop source. Opening Explorer with
// the file pre-selected lets the user do the real drag themselves, the same
// way dragging out of a Downloads folder already works.
export function revealInFileManager(absPath: string): void {
  const platform = os.platform();

  if (platform === "win32") {
    // explorer.exe routinely exits non-zero even on success; this is fire-and-forget.
    execFile("explorer.exe", [`/select,${absPath}`], () => {});
  } else if (platform === "darwin") {
    execFile("open", ["-R", absPath], () => {});
  } else {
    execFile("xdg-open", [path.dirname(absPath)], () => {});
  }
}
