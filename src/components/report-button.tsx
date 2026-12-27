import Link from "next/link";
import { getSession } from "@/lib/auth";
import { ReportDialog } from "./report-dialog";

type Props = { target: { userId: string } | { eventId: string } | { organisationId: string } };

export async function ReportButton({ target }: Props) {
  const session = await getSession();
  if (!session) {
    return (
      <Link href="/aanmelden" className="link inline-flex min-h-11 items-center text-sm">
        Meld je aan om dit te melden
      </Link>
    );
  }
  if ("userId" in target && target.userId === session.user.id) return null;
  return <ReportDialog target={target} />;
}
