import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getManagedEvent, getScanCount } from "@/lib/tickets";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Tickets scannen" };

export default async function ScanPage({ params }: PageProps<"/organisaties/[slug]/beheer/fuiven/[id]/scan">) {
  const { slug, id } = await params;
  const user = await requireUser();
  const managed = await getManagedEvent(id, user.id);
  if (!managed || managed.organisationSlug !== slug) notFound();

  const { event } = managed;
  const count = await getScanCount(id);
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="space-y-2">
        <h1>Tickets scannen</h1>
        <p className="font-semibold break-words">{event.title}</p>
      </div>
      {event.status === "published" ? (
        <Scanner
          eventId={id}
          countUrl={`/organisaties/${slug}/beheer/fuiven/${id}/scan/stand`}
          initialCount={count}
        />
      ) : (
        <p className="text-lg font-bold text-stamp">
          {event.status === "cancelled"
            ? "Deze fuif is geannuleerd. Je kan geen tickets scannen."
            : "Deze fuif is nog niet gepubliceerd. Je kan nog geen tickets scannen."}
        </p>
      )}
    </div>
  );
}
