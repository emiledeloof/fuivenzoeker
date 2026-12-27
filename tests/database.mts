// Gives every run its own database, on the server of DATABASE_URL or the one of compose.dev.yaml.
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "pg";
import "./hooks.mts"; // Node does not run --import before this file

const server = process.env.DATABASE_URL ?? "postgres://fuivenzoeker:fuivenzoeker@localhost:5432/fuivenzoeker";
const name = `test_${randomBytes(6).toString("hex")}`;

async function onServer(sql: string) {
  const client = new Client(server);
  await client.connect();
  await client.query(sql);
  await client.end();
}

export async function globalSetup() {
  process.env.UPLOAD_DIR = await mkdtemp(path.join(tmpdir(), "uploads-"));
  await onServer(`create database ${name}`);
  const url = new URL(server);
  url.pathname = name;
  process.env.DATABASE_URL = url.href;
  const { runMigrations } = await import("@/db/migrate");
  const { pool } = await import("@/db");
  await runMigrations();
  await pool.end();
}

export async function globalTeardown() {
  await onServer(`drop database ${name} with (force)`);
  await rm(process.env.UPLOAD_DIR!, { recursive: true });
}
