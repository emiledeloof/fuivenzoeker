import { and, count, eq, isNull } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { notification } from "@/db/schema";
import { Link } from "./link";

export async function NotificationBell({ userId }: { userId: string }) {
  const t = await getTranslations("notifications");
  const [{ unread }] = await db
    .select({ unread: count() })
    .from(notification)
    .where(and(eq(notification.userId, userId), isNull(notification.readAt)));
  return (
    <Link href="/meldingen" aria-label={t("label", { unread })} className="relative grid size-11 place-items-center">
      <svg aria-hidden viewBox="0 0 24 24" className="size-7 fill-none stroke-current stroke-2">
        <path
          d="M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {unread > 0 && (
        <span className="absolute top-0 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-stamp px-1 text-xs font-bold text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
