import { and, eq, gt, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { db } from "@/db";
import { memberInvitation, organisation } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { isUuid } from "@/lib/validation";
import { roles } from "../../organisaties/labels";
import { acceptInvitation } from "./actions";

export const metadata: Metadata = {
  title: "Uitnodiging",
  robots: { index: false },
  referrer: "no-referrer", // the address of this page is a secret
};

export default async function InvitationPage({ params }: PageProps<"/uitnodiging/[id]">) {
  const { id } = await params;
  const session = await getSession();
  const [invitation] = isUuid(id)
    ? await db
        .select({ email: memberInvitation.email, role: memberInvitation.role, name: organisation.name })
        .from(memberInvitation)
        .innerJoin(organisation, eq(organisation.id, memberInvitation.organisationId))
        .where(and(eq(memberInvitation.id, id), gt(memberInvitation.expiresAt, sql`now()`)))
    : [];

  if (!invitation) {
    return (
      <div className="mx-auto max-w-sm space-y-4">
        <h1>Deze uitnodiging is niet geldig</h1>
        <p>
          De link is verlopen, ingetrokken of al gebruikt. Vraag een beheerder van de organisatie om je opnieuw uit te
          nodigen.
        </p>
        {session && (
          <Link href="/organisaties" className="link inline-block py-2">
            Mijn organisaties
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="break-words">Uitnodiging van {invitation.name}</h1>
      <p>Je bent uitgenodigd als {roles[invitation.role].toLowerCase()}.</p>
      {!session ? (
        <>
          <p>
            Meld je aan met het e-mailadres waarop je de uitnodiging kreeg, of maak er een account mee. Open daarna de
            link in de mail opnieuw.
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/aanmelden" className="button">
              Aanmelden
            </Link>
            <Link href="/registreren" className="link py-3">
              Maak een account
            </Link>
          </div>
        </>
      ) : session.user.email === invitation.email ? (
        <ActionForm action={acceptInvitation.bind(null, id)}>
          <button className="button w-full">Uitnodiging aanvaarden</button>
        </ActionForm>
      ) : (
        <p>
          Deze uitnodiging is voor een ander e-mailadres dan dat van je account. Meld je aan met het adres waarop je de
          mail kreeg.
        </p>
      )}
    </div>
  );
}
