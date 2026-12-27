type SaleWindow = { salesStartAt: Date | null; salesEndAt: Date | null; capacity: number };

export function saleState(type: SaleWindow, taken: number, now: Date) {
  if (type.salesEndAt && type.salesEndAt <= now) return "ended";
  if (type.salesStartAt && type.salesStartAt > now) return "not_started";
  return taken >= type.capacity ? "sold_out" : "open";
}

/** A whole number from a form field, or null when it is missing or out of range. */
export function parseCount(value: unknown, max: number) {
  if (typeof value !== "string" || !/^\d{1,9}$/.test(value)) return null;
  const count = Number(value);
  return count >= 1 && count <= max ? count : null;
}

/** Semicolons, because that is what a Belgian Excel splits on; the BOM makes it read accents. */
export function toCsv(rows: string[][]) {
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n") + "\r\n";
}

function csvCell(value: string) {
  // A spreadsheet runs a cell that starts with one of these as a formula; the quote makes it text.
  const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
