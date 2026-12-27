import { exportUser } from "@/lib/account";
import { requireUser } from "@/lib/auth";

export async function GET() {
  const { id } = await requireUser();
  return new Response(JSON.stringify(await exportUser(id), null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="fuivenzoeker-gegevens.json"',
      "Cache-Control": "no-store",
    },
  });
}
