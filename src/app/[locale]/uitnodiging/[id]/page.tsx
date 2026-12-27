import { and, eq, gt, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Link } from "@/components/link";
import { db } from "@/db";
import { memberInvitation, organisation } from "@/db/schema";
import { pageTitle } from "@/i18n/page-title";
import { getSession } from "@/lib/auth";
import { isUuid } from "@/lib/validation";
import { acceptInvitation } from "./actions";

export const generateMetadata = pageTitle("invitation", {
  robots: { index: false },
  referrer: "no-referrer", // the address of this page is a secret
});

export default async function InvitationPage({ params }: PageProps<"/[locale]/uitnodiging/[id]">) {
  const { id } = await params;
  const session = await getSession();
  const [t, title, roles, auth] = await Promise.all([
    getTranslations("invitation"),
    getTranslations("titles"),
    getTranslations("roles"),
    getTranslations("auth"),
  ]);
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
        <h1>{t("invalid")}</h1>
        <p>{t("invalidHint")}</p>
        {session && (
          <Link href="/organisaties" className="link inline-block py-2">
            {title("organisations")}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="break-words">{t("title", { name: invitation.name })}</h1>
      <p>{t("role", { role: roles(invitation.role).toLowerCase() })}</p>
      {!session ? (
        <>
          <p>{t("signInHint")}</p>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/aanmelden" className="button">
              {title("signIn")}
            </Link>
            <Link href="/registreren" className="link py-3">
              {auth("signUpLink")}
            </Link>
          </div>
        </>
      ) : session.user.email === invitation.email ? (
        <ActionForm action={acceptInvitation.bind(null, id)}>
          <button className="button w-full">{t("accept")}</button>
        </ActionForm>
      ) : (
        <p>{t("otherEmail")}</p>
      )}
    </div>
  );
}
