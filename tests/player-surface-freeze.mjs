/**
 * One-roof P1: player and guest routes must stay byte-for-byte identical
 * to the production tree this branch started from. The digest covers
 * middleware, the root layout and global CSS (they paint /tv), /tv, /welcome,
 * /go, /api/tv, and /api/guesty. Update the digest only in a PR that
 * intentionally changes one of those files.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXPECTED =
  "3cf04912a8bc18a6e892d5cf3ae2c12f859ce9d6c65be8b86f316ce1c2caef61";

const root = fileURLToPath(new URL("..", import.meta.url));
const files = [];

function addFile(rel) {
  files.push(rel.split("\\").join("/"));
}

function walk(relDir) {
  const abs = join(root, relDir);
  for (const name of readdirSync(abs).sort()) {
    const rel = join(relDir, name).split("\\").join("/");
    if (statSync(join(root, rel)).isDirectory()) walk(rel);
    else addFile(rel);
  }
}

for (const file of [
  "middleware.ts",
  "app/layout.tsx",
  "app/globals.css",
  "app/page.tsx",
  "app/global-error.tsx",
  "public/tv-sw.js",
  "public/tv-sw-policy.js",
]) {
  addFile(file);
}
for (const dir of ["app/tv", "app/welcome", "app/go", "app/api/tv", "app/api/guesty"]) {
  walk(dir);
}
files.sort();

const hash = createHash("sha256");
let leaked = false;
for (const rel of files) {
  const buf = readFileSync(join(root, rel));
  if (buf.includes(Buffer.from("haven-ops"))) {
    console.log(`FAIL  player file mentions haven-ops — ${rel}`);
    leaked = true;
  }
  hash.update(rel);
  hash.update("\0");
  hash.update(buf);
  hash.update("\0");
}

const digest = hash.digest("hex");
if (leaked) process.exit(1);
if (digest !== EXPECTED) {
  console.log(`FAIL  player surface digest — ${digest}`);
  process.exit(1);
}
console.log(`PASS  player surface digest (${files.length} files)`);
