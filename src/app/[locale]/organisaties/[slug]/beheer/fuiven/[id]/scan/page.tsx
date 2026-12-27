import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { pageTitle } from "@/i18n/page-title";
import { requireUser } from "@/lib/auth";
import { getManagedEvent, getScanCount } from "@/lib/tickets";
import { LostScans } from "./lost-scans";
import { Scanner } from "./scanner";

export const generateMetadata = pageTitle("scan");

export default async function ScanPage({ params }: PageProps<"/[locale]/organisaties/[slug]/beheer/fuiven/[id]/scan">) {
  const { slug, id } = await params;
  const user = await requireUser();
  const managed = await getManagedEvent(id, user.id);
  if (!managed || managed.organisationSlug !== slug) notFound();

  const [t, title] = await Promise.all([getTranslations("scan"), getTranslations("titles")]);
  const { event } = managed;
  const count = await getScanCount(id);
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="space-y-2">
        <h1>{title("scan")}</h1>
        <p className="font-semibold break-words">{event.title}</p>
      </div>
      {event.status === "published" ? (
        <Scanner eventId={id} url={`/organisaties/${slug}/beheer/fuiven/${id}/scan/stand`} initialCount={count} />
      ) : (
        <>
          <p className="text-lg font-bold text-stamp">
            {event.status === "cancelled" ? t("cancelledEvent") : t("draftEvent")}
          </p>
          <LostScans eventId={id} />
        </>
      )}
    </div>
  );
}
