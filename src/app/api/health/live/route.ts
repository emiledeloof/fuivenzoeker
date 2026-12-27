import { connection } from "next/server";

/** Liveness: leaves the database out, because restarting the app does not repair an outage there. */
export async function GET() {
  await connection();
  return Response.json({ status: "ok" });
}
