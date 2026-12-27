import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth";
import { Link } from "./link";
import { Avatar } from "./avatar";
import { NotificationBell } from "./notification-bell";

export async function UserMenu() {
  const session = await getSession();
  if (!session) {
    return (
      <Link href="/aanmelden" className="link flex min-h-11 items-center">
        {(await getTranslations("site"))("signIn")}
      </Link>
    );
  }
  const { id, username, name, image } = session.user;
  return (
    <div className="flex items-center gap-4">
      <NotificationBell userId={id} />
      <Link href={`/u/${username}`} className="flex min-h-11 items-center gap-2 font-semibold">
        <Avatar name={name} image={image} className="size-9 text-base" />
        <span className="max-w-32 truncate max-sm:sr-only">{name}</span>
      </Link>
    </div>
  );
}
