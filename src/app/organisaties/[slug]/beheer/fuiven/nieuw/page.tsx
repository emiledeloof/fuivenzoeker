import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { requireEditor } from "../../access";
import { createEvent } from "../actions";
import { DraftButtons, EventFields } from "../event-fields";

export const metadata: Metadata = { title: "Nieuwe fuif" };

export default async function NewEventPage({ params }: PageProps<"/organisaties/[slug]/beheer/fuiven/nieuw">) {
  const { slug, name, approvedAt } = (await requireEditor((await params).slug)).organisation;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={`/organisaties/${slug}/beheer`} className="link inline-block py-2">
        Terug naar {name}
      </Link>
      <h1>Nieuwe fuif</h1>
      <ActionForm action={createEvent.bind(null, slug)} className="mb-2 space-y-5">
        <EventFields />
        <DraftButtons approved={approvedAt !== null} />
      </ActionForm>
    </div>
  );
}
