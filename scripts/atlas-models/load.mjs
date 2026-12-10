import { existsSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Run the site's TypeScript directly with Node 24. Match the two import conventions
// used by the existing Next.js engines, only while resolving imports from src.
export const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const src = join(projectRoot, "src");
const require = createRequire(import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL;
    if (!parent?.startsWith("file:") || !fileURLToPath(parent).startsWith(src + sep)) {
      return nextResolve(specifier, context);
    }
    let target;
    if (specifier.startsWith("@/")) target = join(src, specifier.slice(2));
    else if (specifier.startsWith(".")) target = resolve(dirname(fileURLToPath(parent)), specifier);
    else return nextResolve(specifier, context);
    if (!extname(target) && existsSync(target + ".ts")) target += ".ts";
    const resolved = nextResolve(pathToFileURL(target).href, context);
    if (extname(target) === ".ts") return { ...resolved, format: "module-typescript" };
    if (extname(target) === ".json") {
      return { ...resolved, importAttributes: { type: "json" } };
    }
    return resolved;
  },
});

export function loadAtlasModule(relativePath) {
  return require(join(projectRoot, relativePath));
}
