import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth";
import { toLocalInput } from "@/lib/dates";
import { toCsv } from "@/lib/ticket-rules";
import { getGuests, getManagedEvent } from "@/lib/tickets";

type Context = RouteContext<"/[locale]/organisaties/[slug]/beheer/fuiven/[id]/tickets/gastenlijst">;

export async function GET(_request: Request, { params }: Context) {
  const [{ id }, session] = await Promise.all([params, getSession()]);
  const managed = session && (await getManagedEvent(id, session.user.id));
  if (managed?.role !== "admin") return new Response(null, { status: 404 });

  const t = await getTranslations("guestList");
  const date = (value: Date | null) => (value ? toLocalInput(value).replace("T", " ") : "");
  const rows = (await getGuests(id)).map((guest) => [
    guest.name,
    guest.username,
    guest.typeName,
    date(guest.createdAt),
    date(guest.scannedAt),
  ]);
  const header = [t("name"), t("username"), t("ticket"), t("taken"), t("scanned")];
  return new Response(toCsv([header, ...rows]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${t("fileName")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
