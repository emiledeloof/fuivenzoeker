import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Link } from "@/components/link";
import { pageTitle } from "@/i18n/page-title";
import { findSource } from "@/lib/event-copy";
import { requireEditor } from "../../access";
import { createEvent } from "../actions";
import { DraftButtons, EventFields } from "../event-fields";

export const generateMetadata = pageTitle("newEvent");

export default async function NewEventPage({
  params,
  searchParams,
}: PageProps<"/[locale]/organisaties/[slug]/beheer/fuiven/nieuw">) {
  const { id, slug, name, approvedAt } = (await requireEditor((await params).slug)).organisation;
  const { kopie } = await searchParams;
  const source = kopie === undefined ? null : await findSource(id, kopie);
  if (kopie !== undefined && !source) notFound();
  const [t, title] = await Promise.all([getTranslations("eventForm"), getTranslations("titles")]);
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={`/organisaties/${slug}/beheer`} className="link inline-block py-2">
        {t("back", { name })}
      </Link>
      <h1>{title("newEvent")}</h1>
      {source && (
        <div className="space-y-2">
          <p className="break-words">{t("copyOf", { title: source.event.title })}</p>
          {source.types.length > 0 && (
            <p className="break-words">{t("copyTypes", { types: source.types.map((type) => type.name).join(", ") })}</p>
          )}
        </div>
      )}
      {/* The key: without it, going from one copy to another keeps what is in the fields. */}
      <ActionForm key={source?.event.id ?? "new"} action={createEvent.bind(null, slug)} className="mb-2 space-y-5">
        {source && <input type="hidden" name="copyOf" value={source.event.id} />}
        <EventFields event={source ? { ...source.event, startsAt: undefined, endsAt: undefined } : undefined} />
        <DraftButtons approved={approvedAt !== null} />
      </ActionForm>
    </div>
  );
}
