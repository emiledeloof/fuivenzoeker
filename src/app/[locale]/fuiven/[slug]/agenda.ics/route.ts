import { getLocale, getTranslations } from "next-intl/server";
import { localePath } from "@/i18n/locales";
import { calendarFile } from "@/lib/calendar";
import { findEvent } from "../find-event";

export async function GET(_request: Request, { params }: RouteContext<"/[locale]/fuiven/[slug]/agenda.ics">) {
  const [found, locale, t] = await Promise.all([
    params.then(({ slug }) => findEvent(slug)),
    getLocale(),
    getTranslations("event"),
  ]);
  if (!found) return new Response(null, { status: 404 });

  const { event, organisation } = found;
  const file = calendarFile({
    ...event,
    organiser: t("organisedBy", { organisation: organisation.name }),
    url: process.env.BETTER_AUTH_URL + localePath(locale, `/fuiven/${event.slug}`),
  });
  return new Response(file, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      // Inline and not as attachment, so that a phone can open it in its calendar.
      "Content-Disposition": `inline; filename="${event.slug}.ics"`,
      // Members also get their drafts here, and a change must reach the next import.
      "Cache-Control": "private, no-cache",
    },
  });
}
