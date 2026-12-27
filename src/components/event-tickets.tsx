import { and, eq, gt } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { io } from "next/cache";
import { joinLine, leaveLine } from "@/app/[locale]/tickets/actions";
import { ClaimForm } from "@/app/[locale]/tickets/claim-form";
import { db } from "@/db";
import { event } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { formatShortDateTime } from "@/lib/dates";
import { saleState } from "@/lib/ticket-rules";
import { getTicketTypes } from "@/lib/tickets";
import { ActionButton } from "./action-button";
import { Link } from "./link";

export async function EventTickets({ eventId }: { eventId: string }) {
  const session = await getSession();
  await io(); // the time below must not end up in a prerendered page
  const now = new Date();
  const [fuif, types] = await Promise.all([
    db.query.event.findFirst({
      where: and(eq(event.id, eventId), eq(event.status, "published"), gt(event.endsAt, now)),
    }),
    getTicketTypes(eventId, session?.user.id),
  ]);
  if (!fuif || types.length === 0) return null;

  const [locale, t] = await Promise.all([getLocale(), getTranslations("claim")]);
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">{t("title")}</h2>
      <ul className="divide-y-2 divide-ink rounded-lg border-2 border-ink bg-white">
        {types.map(({ type, taken, mine, place }) => {
          const state = saleState(type, taken, now);
          const left = type.capacity - taken;
          const most = Math.min(left, type.maxPerUser - mine);
          return (
            <li key={type.id} className="space-y-3 p-4">
              <div>
                <h3 className="text-lg font-bold break-words">{type.name}</h3>
                <p>
                  {state === "ended" && t("ended")}
                  {state === "not_started" &&
                    t("notStarted", { date: formatShortDateTime(type.salesStartAt!, locale) })}
                  {state === "sold_out" && t("soldOut")}
                  {state === "open" && t("left", { left })}
                </p>
                {mine > 0 && (
                  <p>
                    {t("mine", { count: mine })}{" "}
                    <Link href="/tickets" className="link inline-flex min-h-11 items-center">
                      {t("view")}
                    </Link>
                  </p>
                )}
              </div>
              {state === "open" && session && most > 0 && <ClaimForm typeId={type.id} name={type.name} most={most} />}
              {state === "open" && session && most <= 0 && <p>{t("maximum")}</p>}
              {place > 0 && state !== "ended" && mine < type.maxPerUser && (
                <>
                  <p className="font-semibold">{t("waiting", { place })}</p>
                  <p className="text-sm">{t("waitingHint")}</p>
                  <ActionButton
                    action={leaveLine.bind(null, type.id)}
                    className="link min-h-11 cursor-pointer"
                    aria-label={t("leaveLabel", { name: type.name })}
                  >
                    {t("leave")}
                  </ActionButton>
                </>
              )}
              {place === 0 && state === "sold_out" && session && mine < type.maxPerUser && (
                <>
                  <p className="text-sm">{t("joinHint")}</p>
                  <ActionButton action={joinLine.bind(null, type.id)} aria-label={t("joinLabel", { name: type.name })}>
                    {t("join")}
                  </ActionButton>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {!session && (
        <p>
          {t.rich("signIn", {
            link: (text) => (
              <Link href="/aanmelden" className="link inline-flex min-h-11 items-center">
                {text}
              </Link>
            ),
          })}
        </p>
      )}
    </section>
  );
}
