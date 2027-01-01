import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Resolve extensionless relative imports in TypeScript modules under test. */
export async function resolve(specifier, context, nextResolve) {
  if (
    specifier.startsWith(".") &&
    context.parentURL &&
    context.parentURL.startsWith("file:")
  ) {
    const parentDir = dirname(fileURLToPath(context.parentURL));
    const base = `${parentDir}/${specifier.replace(/^\.\//, "")}`;
    for (const ext of ["", ".ts", ".tsx", ".js", ".mjs"]) {
      const candidate = `${base}${ext}`;
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
  }
  return nextResolve(specifier, context);
}
