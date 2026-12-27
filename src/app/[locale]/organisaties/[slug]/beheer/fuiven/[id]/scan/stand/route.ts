import { getSession } from "@/lib/auth";
import { getManagedEvent, getScanCount } from "@/lib/tickets";

type Context = RouteContext<"/[locale]/organisaties/[slug]/beheer/fuiven/[id]/scan/stand">;

export async function GET(_request: Request, { params }: Context) {
  const [{ id }, session] = await Promise.all([params, getSession()]);
  if (!session || !(await getManagedEvent(id, session.user.id))) return new Response(null, { status: 404 });
  return Response.json(await getScanCount(id));
}
