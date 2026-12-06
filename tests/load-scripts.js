import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

// The extension scripts are classic scripts, not modules. Run them in a
// sloppy-mode context so their globals stay visible to the tests.
export function loadExtensionScripts(filenames, extra = {}) {
  const context = vm.createContext({
    console,
    ...extra,
  });
  for (const name of filenames) {
    const filename = path.resolve(name);
    const code = fs.readFileSync(filename, "utf8");
    vm.runInContext(code, context, { filename });
  }
  return context;
}
