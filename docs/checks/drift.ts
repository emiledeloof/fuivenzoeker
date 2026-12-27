// Fails when the documentation and the app no longer say the same.
import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { APP, readDatabase, readEnvNames, readLimits, readRequiredEnv, readSource } from "../src/lib/app.ts";
import { variables } from "../src/lib/env.ts";
import { roles } from "../src/lib/roles.ts";
import { areas, limitNames } from "../src/lib/tables.ts";

const DOCS = "src/content/docs";
const pages = (pattern: string) =>
  globSync(pattern, { cwd: DOCS }).sort().map((file) => ({ file, text: readFileSync(path.join(DOCS, file), "utf8") }));
const guideNl = pages("{index.mdx,bezoekers/*,organisatoren/*,moderatoren/*}");
const guideEn = pages("en/{index.mdx,bezoekers/*,organisatoren/*,moderatoren/*}");
const technical = pages("en/{run,develop}/*");

test("every table is described, and nothing else", () => {
  const described = areas.flatMap(({ tables }) => Object.keys(tables));
  assert.deepEqual(described.sort(), readDatabase().tables.map(({ name }) => name).sort());
});

test("the role explorer knows every role", () => {
  assert.deepEqual(Object.keys(roles).filter((role) => role !== "none"), readDatabase().enums.member_role);
});

test("every environment variable is described", () => {
  assert.deepEqual(Object.keys(variables).sort(), readEnvNames().sort());
  assert.deepEqual(Object.keys(variables).sort(), readRequiredEnv().sort());
});

test("every limited action has a name", () => {
  assert.deepEqual(readLimits().map(({ key }) => key), Object.keys(limitNames).sort());
});

test("both languages have the same guide", () => {
  assert.ok(guideNl.length > 1);
  assert.deepEqual(guideEn.map(({ file }) => file.slice("en/".length)), guideNl.map(({ file }) => file));
  const outline = (text: string) => text.match(/^#+ |^<[A-Z]\w+|^!\[/gm) ?? [];
  guideNl.forEach(({ file, text }, i) => assert.deepEqual(outline(guideEn[i].text), outline(text), file));
});

test("every text in bold in the guide is on the screen of the app", () => {
  const source = readSource().replaceAll('\\"', '"');
  const missing = [...guideNl, ...guideEn].flatMap(({ file, text }) =>
    [...text.matchAll(/\*\*(.+?)\*\*/gs)]
      .map(([, label]) => label.replace(/\s+/g, " "))
      .filter((label) => !source.includes(label))
      .map((label) => `${file}: ${label}`),
  );
  assert.deepEqual(missing, []);
});

test("every file of the app that is mentioned exists", () => {
  const missing = technical.flatMap(({ file, text }) =>
    [...text.matchAll(/`((?:src|drizzle|\.github)\/[^`\s]*|[\w.-]+\.(?:ts|yaml|mjs|json))`/g)]
      .filter(([, name]) => !existsSync(path.join(APP, name)))
      .map(([, name]) => `${file}: ${name}`),
  );
  assert.deepEqual(missing, []);
});
