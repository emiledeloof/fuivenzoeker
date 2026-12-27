export async function register() {
  // A block instead of an early return, so the build leaves process.exit out of the Edge bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;

    const required = ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "SMTP_URL", "MAIL_FROM", "UPLOAD_DIR"];
    const missing = required.filter((name) => !process.env[name]);
    if (missing.length) {
      // Next would keep running without answering anything when this throws.
      console.error(`Missing environment variables: ${missing.join(", ")}`);
      process.exit(1);
    }

    const { runMigrations } = await import("./db/migrate");
    await runMigrations();

    const { startEventNews } = await import("./lib/event-news");
    startEventNews();
  }
}
