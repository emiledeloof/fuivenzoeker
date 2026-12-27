import type { InferSelectModel } from "drizzle-orm";
import type { event } from "@/db/schema";

type Props = { event: InferSelectModel<typeof event>; organisationName: string };

export function EventCard({ event }: Props) {
  return <p>{event.title}</p>;
}
