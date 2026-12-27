import type { Lang } from "./text.ts";

export const pageLang = (): Lang => (document.documentElement.lang.startsWith("en") ? "en" : "nl");

/** A line with yes or no, as a word and not only as a colour. */
export function answer(lang: Lang, yes: boolean, what: string, reason?: string) {
  const item = document.createElement("li");
  const word = document.createElement("span");
  word.className = yes ? "yes" : "no";
  word.textContent = { nl: ["✗ Nee", "✓ Ja"], en: ["✗ No", "✓ Yes"] }[lang][Number(yes)];
  const text = document.createElement("span");
  text.textContent = what;
  if (reason) {
    const small = document.createElement("small");
    small.textContent = reason;
    text.append(small);
  }
  item.append(word, text);
  return item;
}

/** Copies the text and says so on the button for a moment. */
export async function copy(button: HTMLButtonElement, text: string) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Copying is blocked, select the text"; // also when the page is not served over https
  }
  setTimeout(() => (button.textContent = label), 2500);
}
