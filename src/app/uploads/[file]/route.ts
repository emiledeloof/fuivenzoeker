import { readUpload } from "@/lib/uploads";

export async function GET(_request: Request, { params }: RouteContext<"/uploads/[file]">) {
  const file = await readUpload((await params).file);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "image/webp",
      // Short and private, so a deleted photo does not live on in caches.
      "Cache-Control": "private, max-age=3600",
    },
  });
}
