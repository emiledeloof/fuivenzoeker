import { connection } from "next/server";
import { pool } from "@/db";

export async function GET() {
  await connection();
  try {
    await pool.query("select 1");
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "database unavailable" }, { status: 503 });
  }
}
