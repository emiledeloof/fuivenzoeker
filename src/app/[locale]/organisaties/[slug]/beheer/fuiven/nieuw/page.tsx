import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Link } from "@/components/link";
import { pageTitle } from "@/i18n/page-title";
import { requireEditor } from "../../access";
import { createEvent } from "../actions";
import { DraftButtons, EventFields } from "../event-fields";

export const generateMetadata = pageTitle("newEvent");

export default async function NewEventPage({ params }: PageProps<"/[locale]/organisaties/[slug]/beheer/fuiven/nieuw">) {
  const { slug, name, approvedAt } = (await requireEditor((await params).slug)).organisation;
  const [t, title] = await Promise.all([getTranslations("eventForm"), getTranslations("titles")]);
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={`/organisaties/${slug}/beheer`} className="link inline-block py-2">
        {t("back", { name })}
      </Link>
      <h1>{title("newEvent")}</h1>
      <ActionForm action={createEvent.bind(null, slug)} className="mb-2 space-y-5">
        <EventFields />
        <DraftButtons approved={approvedAt !== null} />
      </ActionForm>
    </div>
  );
}
