import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { pool } from ".";

export async function runMigrations() {
  const client = await pool.connect();
  try {
    // Drizzle takes no lock itself, so two containers starting together would collide.
    await client.query("select pg_advisory_lock(727001)");
    await migrate(drizzle({ client }), { migrationsFolder: "drizzle" });
  } finally {
    client.release(true); // closing the connection also releases the lock
  }
}
