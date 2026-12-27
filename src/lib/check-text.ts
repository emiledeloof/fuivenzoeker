import { wordList } from "./word-list.ts";

// Invisible characters stay inside a word, so they cannot split it.
const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}\p{Cf}@$]*/gu;
const LOOKALIKES: Record<string, string> = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", $: "s" };

/** Lower case, without accents, digits around the word or digits in place of letters. */
const normalise = (word: string) =>
  word
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}@$]/gu, "") // also the spaces that some single characters turn into
    .toLowerCase()
    .replace(/^\d+|\d+$/g, "")
    .replace(/[0134578@$]/g, (character) => LOOKALIKES[character]);

/** The words with one space around each, so counting spaces finds a word back in the text. */
const joinWords = (words: string[]) => ` ${words.map(normalise).join(" ")} `;

// A letter that is repeated three times or more counts as one. Twice does not: that makes other, ordinary words.
// shortcut: whole words as written here, add spaced-out letters when moderators see that trick
const patterns = wordList.map((entry) =>
  joinWords(entry.match(WORD)!).replace(/(\p{L})\1*/gu, (run, letter) => `(?:${run}|${letter}{3,})`),
);
const listed = new RegExp(patterns.map((pattern) => `(?:${pattern})`).join("|"), "u");

const CONTEXT = 40;

/** The first place in the text that is on the word list, with a few words around it, or null. */
export function findListed(text: string) {
  const words = [...text.matchAll(WORD)];
  const joined = joinWords(words.map(([word]) => word));
  const found = listed.exec(joined);
  if (!found) return null;
  const first = joined.slice(0, found.index).split(" ").length - 1;
  const last = first + found[0].trim().split(" ").length - 1;
  const from = Math.max(0, words[first].index - CONTEXT);
  const to = words[last].index + words[last][0].length + CONTEXT;
  return `${from > 0 ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
}
