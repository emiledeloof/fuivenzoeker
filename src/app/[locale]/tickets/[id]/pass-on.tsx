import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { getFriends } from "@/lib/friends";
import { passOn } from "../actions";

export async function PassOn({ ticketId, userId }: { ticketId: string; userId: string }) {
  const [t, friends] = await Promise.all([getTranslations("tickets"), getFriends(userId)]);
  if (friends.length === 0) return null;
  return (
    <details>
      <summary className="link flex min-h-11 w-fit cursor-pointer items-center">{t("passOn")}</summary>
      <ActionForm action={passOn.bind(null, ticketId)} confirm={t("passOnConfirm")} className="space-y-4 pt-2">
        <div role="radiogroup" aria-label={t("passOnTo")} className="max-h-72 overflow-y-auto">
          {friends.map((friend) => (
            <label key={friend.id} className="flex min-h-14 items-center gap-3">
              <input type="radio" name="friend" value={friend.id} required className="size-5 shrink-0 accent-brand" />
              <Avatar name={friend.name} image={friend.image} className="size-9 text-base" />
              <span className="min-w-0">
                <span className="block truncate">{friend.name}</span>
                <span className="block truncate text-sm">@{friend.username}</span>
              </span>
            </label>
          ))}
        </div>
        <button className="button">{t("passOnSubmit")}</button>
      </ActionForm>
    </details>
  );
}
