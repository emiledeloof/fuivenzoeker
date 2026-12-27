"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/db";
import { notification } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export async function markAllRead() {
  const { id } = await requireUser();
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.userId, id), isNull(notification.readAt)));
  refresh(); // the bell in the header
}
