import { fromLocalInput, toLocalInput } from "../../lib/dates.ts";

type Params = Record<string, string | string[] | undefined>;

/** Midnight in Belgium, a number of days after the given yyyy-mm-dd. */
function midnight(day: string, plusDays = 0) {
  const date = new Date(`${day}T00:00Z`);
  date.setUTCDate(date.getUTCDate() + plusDays);
  return fromLocalInput(`${date.toISOString().slice(0, 10)}T00:00`);
}

/** Reads the search parameters of the feed; anything invalid counts as not filled in. */
export function parseFilters(params: Params, now: Date) {
  const text = (name: string) => {
    const value = params[name];
    return typeof value === "string" ? value.trim() : "";
  };

  // Postgres refuses text with a NUL character.
  const q = text("q").replaceAll("\0", "").slice(0, 80);
  const page = /^[1-9]\d{0,3}$/.test(text("pagina")) ? Number(text("pagina")) : 1;
  const chosen = /^20\d\d-\d\d-\d\d$/.test(text("vanaf")) ? fromLocalInput(`${text("vanaf")}T00:00`) : null;

  // A chosen date wins from a period, because together they can contradict each other.
  if (chosen) return { q, page, when: "", date: text("vanaf"), from: chosen, until: null };

  const today = toLocalInput(now).slice(0, 10);
  if (text("wanneer") === "weekend") {
    const weekday = new Date(`${today}T00:00Z`).getUTCDay() || 7; // Monday is 1, Sunday is 7
    const from = midnight(today, 5 - weekday);
    return { q, page, when: "weekend", date: "", from, until: midnight(today, 8 - weekday) };
  }
  if (text("wanneer") === "maand") {
    const [year, month] = today.split("-").map(Number);
    const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    return { q, page, when: "maand", date: "", from: null, until: midnight(nextMonth) };
  }
  return { q, page, when: "", date: "", from: null, until: null };
}

/** A LIKE pattern that finds the text literally. */
export const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
