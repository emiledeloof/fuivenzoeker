// Follows every internal link in the built site, menus and interactive parts included.
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const DIST = path.resolve("dist");
const BASE = (process.env.DOCS_BASE ?? "/").replace(/\/?$/, "/");
const html = new Map(globSync("**/*.html", { cwd: DIST }).map((file) => [file, readFileSync(path.join(DIST, file), "utf8")]));
const problems = new Set<string>();

for (const [file, text] of html) {
  const here = new URL(file.replace(/index\.html$/, ""), `http://docs${BASE}`);
  for (const [, value] of text.matchAll(/<[a-z][^>]*?\s(?:href|src)="([^"]*)"/g)) {
    const url = new URL(value.replaceAll("&amp;", "&"), here);
    if (url.origin !== here.origin) continue;
    if (!url.pathname.startsWith(BASE)) {
      problems.add(`${file}: ${value} is outside ${BASE}`);
      continue;
    }
    let target = decodeURIComponent(url.pathname.slice(BASE.length));
    if (target === "" || target.endsWith("/")) target += "index.html";
    const full = path.join(DIST, target);
    if (!existsSync(full) || statSync(full).isDirectory()) {
      problems.add(`${file}: ${value} does not exist`);
      continue;
    }
    const id = decodeURIComponent(url.hash.slice(1));
    if (id && html.has(target) && !html.get(target)!.includes(` id="${id}"`)) problems.add(`${file}: ${value} has no such heading`);
  }
}

if (html.size === 0) problems.add("dist has no pages");
if (problems.size) {
  console.error([...problems].join("\n"));
  process.exit(1);
}
console.log(`Links in ${html.size} pages are fine.`);
