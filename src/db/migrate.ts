import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { pool } from ".";

export const runMigrations = () =>
  migrateOnce().catch((error) => {
    // Next would keep running and answer every request with a 500, also once the database is back.
    console.error("Migrating the database failed", error);
    process.exit(1);
  });

async function migrateOnce() {
  const client = await pool.connect();
  try {
    // Drizzle takes no lock itself, so two containers starting together would collide.
    await client.query("select pg_advisory_lock(727001)");
    await migrate(drizzle({ client }), { migrationsFolder: "drizzle" });
  } finally {
    client.release(true); // closing the connection also releases the lock
  }
}
