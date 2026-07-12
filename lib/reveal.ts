import { exec, execFile } from "node:child_process";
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
    // explorer.exe does its own raw command-line parsing for /select, rather
    // than standard argv parsing — execFile's automatic quoting wraps the
    // *entire* argument (including the "/select," prefix) when the path has
    // spaces, which explorer's parser can't handle, and it silently falls
    // back to the default folder. Using exec (shell-invoked) with the quotes
    // placed only around the path, as explorer itself expects, avoids that.
    // Paths here always come from the trusted samples DB, never raw request
    // input, but strip stray quote characters defensively regardless.
    const safePath = absPath.replace(/"/g, "");
    exec(`explorer.exe /select,"${safePath}"`, () => {});
  } else if (platform === "darwin") {
    execFile("open", ["-R", absPath], () => {});
  } else {
    execFile("xdg-open", [path.dirname(absPath)], () => {});
  }
}
