import { getTranslations } from "next-intl/server";
import { exportUser } from "@/lib/account";
import { requireUser } from "@/lib/auth";

export async function GET() {
  const { id } = await requireUser();
  const t = await getTranslations("settings");
  return new Response(JSON.stringify(await exportUser(id), null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${t("fileName")}"`,
      "Cache-Control": "no-store",
    },
  });
}
