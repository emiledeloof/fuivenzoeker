import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslator } from "next-intl";
import en from "./en.ts";
import nl from "./nl.ts";

type Tree = { [key: string]: string | Tree };

const flatten = (tree: Tree, path = ""): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[path + key, value]] : flatten(value, `${path}${key}.`),
  );

/** Names of the arguments and tags; the text inside a plural is no argument. */
const names = (text: string) => {
  const plain = text.replace(/(=\d+|one|other) \{[^{}]*\}/g, "");
  const found = [...plain.matchAll(/\{(\w+)|<(\w+)>/g)].map(([, argument, tag]) => argument ?? `<${tag}>`);
  return [...new Set(found)].sort();
};

const dutch = new Map(flatten(nl));
const english = new Map(flatten(en));

test("both languages have the same texts, with the same arguments", () => {
  assert.deepEqual([...english.keys()].sort(), [...dutch.keys()].sort());
  for (const [key, text] of dutch) assert.deepEqual(names(english.get(key)!), names(text), key);
});

test("every text can be formatted", () => {
  for (const [locale, messages] of [
    ["nl", dutch],
    ["en", english],
  ] as const) {
    const onError = (error: Error) => {
      throw error;
    };
    for (const [key, text] of messages) {
      const t = createTranslator({ locale, messages: { text }, onError });
      const values = names(text).map((name) =>
        name.startsWith("<") ? [name.slice(1, -1), (chunks: unknown) => chunks] : [name, 2],
      );
      assert.ok(t.rich("text", Object.fromEntries(values)), key);
    }
  }
});
