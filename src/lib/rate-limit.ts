const windows = new Map<string, { count: number; resetsAt: number }>();

/** Counts one attempt for `key`; false once there were more than `limit` within the window. */
export function withinLimit(key: string, limit: number, windowSeconds: number) {
  // shortcut: counts per process, move to Postgres when the app runs as several containers
  const now = Date.now();
  if (windows.size > 10_000) for (const [k, w] of windows) if (w.resetsAt <= now) windows.delete(k);
  const current = windows.get(key);
  if (!current || current.resetsAt <= now) {
    windows.set(key, { count: 1, resetsAt: now + windowSeconds * 1000 });
    return true;
  }
  return ++current.count <= limit;
}
