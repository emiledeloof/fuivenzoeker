"use client";

import { startTransition, useEffect } from "react";
import { markAllRead } from "./actions";

/** In an effect, because a prefetch renders the page without anyone having seen it. */
export function MarkRead() {
  useEffect(() => {
    startTransition(async () => {
      // Without a connection they simply stay unread.
      await markAllRead().catch(() => {});
    });
  }, []);
  return null;
}
