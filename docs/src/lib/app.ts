// Reads the app next to this folder, so these parts of the documentation cannot fall behind.
// Astro and the checks both run from docs/.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const APP = path.resolve("..");
const read = (file: string) => readFileSync(path.join(APP, file), "utf8");

export type Column = { name: string; type: string; primaryKey: boolean; notNull: boolean; default?: unknown; to?: string; onDelete?: string };
export type Table = { name: string; columns: Column[]; unique: string[] };

type Snapshot = {
  enums: Record<string, { name: string; values: string[] }>;
  tables: Record<
    string,
    {
      name: string;
      columns: Record<string, Omit<Column, "to" | "onDelete">>;
      foreignKeys: Record<string, { tableTo: string; columnsFrom: string[]; onDelete: string }>;
      compositePrimaryKeys: Record<string, { columns: string[] }>;
      uniqueConstraints: Record<string, { columns: string[] }>;
      indexes: Record<string, { isUnique: boolean; columns: { expression: string }[] }>;
    }
  >;
};

/** The database as the newest migration leaves it. CI of the app checks that this equals src/db/schema.ts. */
export function readDatabase() {
  const { entries } = JSON.parse(read("drizzle/meta/_journal.json")) as { entries: { idx: number }[] };
  const last = String(entries.at(-1)!.idx).padStart(4, "0");
  const snapshot = JSON.parse(read(`drizzle/meta/${last}_snapshot.json`)) as Snapshot;
  const enums = Object.fromEntries(Object.values(snapshot.enums).map(({ name, values }) => [name, values]));
  const tables = Object.values(snapshot.tables).map((table): Table => {
    const keys = Object.values(table.foreignKeys);
    const primary = Object.values(table.compositePrimaryKeys).flatMap(({ columns }) => columns);
    return {
      name: table.name,
      columns: Object.values(table.columns).map((column) => {
        const key = keys.find(({ columnsFrom }) => columnsFrom.includes(column.name));
        return {
          ...column,
          primaryKey: column.primaryKey || primary.includes(column.name),
          to: key?.tableTo,
          onDelete: key?.onDelete,
        };
      }),
      unique: [
        ...Object.values(table.uniqueConstraints).map(({ columns }) => columns.join(", ")),
        ...Object.values(table.indexes)
          .filter(({ isUnique }) => isUnique)
          .map(({ columns }) => columns.map(({ expression }) => expression.replaceAll('"', "")).join(", ")),
      ],
    };
  });
  return { enums, tables };
}

const sourceFiles = () =>
  readdirSync(path.join(APP, "src"), { recursive: true, encoding: "utf8" })
    .filter((file) => /(?<!\.test)\.tsx?$/.test(file))
    .map((file) => read(path.join("src", file)));

/** All source code of the app, with line breaks and indentation as one space. */
export const readSource = () => sourceFiles().join("\n").replace(/\s+/g, " ");

/** Every call of withinLimit: the start of its key, the limit and the window. */
export const readLimits = () =>
  [...readSource().matchAll(/withinLimit\( ?`([\w-]+):[^`]+`, (\d+), (\d+)(?:, tx)?,? ?\)/g)]
    .map(([, key, limit, seconds]) => ({ key, limit: Number(limit), seconds: Number(seconds) }))
    .sort((a, b) => a.key.localeCompare(b.key));

export const readEnvNames = () => [...read(".env.example").matchAll(/^([A-Z_]+)=/gm)].map(([, name]) => name);
export const readRequiredEnv = () => {
  const [, list] = /const required = \[([^\]]+)\]/.exec(read("src/instrumentation.ts"))!;
  return [...list.matchAll(/["'](\w+)["']/g)].map(([, name]) => name);
};
