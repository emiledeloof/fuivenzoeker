import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Hot reload re-evaluates this module; reuse the pool so dev does not run out of connections.
const globals = globalThis as { pool?: Pool };
export const pool = (globals.pool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  // The pool replaces a connection that drops while idle; without a listener that is an uncaught exception.
}).on("error", (error) => console.error("Idle database connection dropped:", error.message)));

export const db = drizzle({ client: pool, schema, casing: "snake_case" });
