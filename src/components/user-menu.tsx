import { eq, isNull } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { eventMessage, organisation, report } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { Link } from "./link";
import { Avatar } from "./avatar";
import { NotificationBell } from "./notification-bell";

async function ModerationLink() {
  const [t, waiting, reports, held] = await Promise.all([
    getTranslations("site"),
    db.$count(organisation, isNull(organisation.approvedAt)),
    db.$count(report, isNull(report.resolvedAt)),
    db.$count(eventMessage, eq(eventMessage.state, "waiting")),
  ]);
  return (
    <Link href="/moderatie" className="link flex min-h-11 items-center whitespace-nowrap max-sm:text-sm">
      {t("moderation", { count: waiting + reports + held })}
    </Link>
  );
}

export async function UserMenu() {
  const session = await getSession();
  if (!session) {
    return (
      <Link href="/aanmelden" className="link flex min-h-11 items-center">
        {(await getTranslations("site"))("signIn")}
      </Link>
    );
  }
  const { id, username, name, image, isModerator } = session.user;
  return (
    <div className="flex items-center gap-4">
      {isModerator && <ModerationLink />}
      <NotificationBell userId={id} />
      <Link href={`/u/${username}`} className="flex min-h-11 items-center gap-2 font-semibold">
        <Avatar name={name} image={image} className="size-9 text-base" />
        <span className="max-w-32 truncate max-sm:sr-only">{name}</span>
      </Link>
    </div>
  );
}
