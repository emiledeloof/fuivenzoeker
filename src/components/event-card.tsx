import type { InferSelectModel } from "drizzle-orm";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import type { event } from "@/db/schema";
import { formatShortDate, formatTime } from "@/lib/dates";
import { Link } from "./link";
import { DoorPrice } from "./practical-details";

type Props = { event: InferSelectModel<typeof event>; organisationName: string };

const inks = ["bg-flyer text-ink", "bg-stamp text-paper", "bg-ink text-flyer"];

export function EventCard({ event, organisationName }: Props) {
  const locale = useLocale();
  const statuses = useTranslations("statuses");
  const cancelled = event.status === "cancelled";
  const title = (
    <h3 className={`font-extrabold break-words hyphens-auto ${cancelled ? "line-through decoration-2" : ""}`}>
      {event.title}
    </h3>
  );
  return (
    <Link href={`/fuiven/${event.slug}`} className="group block space-y-2">
      <div
        className={`relative aspect-5/7 overflow-hidden border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] transition-transform group-hover:-translate-y-1 motion-reduce:transition-none ${
          event.poster ? "bg-ink" : inks[parseInt(event.id[0], 16) % inks.length]
        }`}
      >
        {event.poster ? (
          <Image
            src={`/uploads/${event.poster}`}
            alt=""
            fill
            sizes="(min-width: 896px) 272px, (min-width: 640px) 33vw, 50vw"
            className="object-contain"
          />
        ) : (
          <>
            <div
              aria-hidden
              className="absolute inset-x-0 top-0 h-1/2 bg-[radial-gradient(currentColor_28%,transparent_30%)] mask-b-from-0% mask-b-to-100% bg-size-[12px_12px] opacity-60"
            />
            <div className="relative flex h-full items-end p-3 text-2xl leading-none tracking-tight sm:text-3xl [&>h3]:line-clamp-6">
              {title}
            </div>
          </>
        )}
        <p className="absolute top-0 left-0 border-r-2 border-b-2 border-ink bg-paper px-2 py-1 text-sm font-extrabold text-ink">
          {formatShortDate(event.startsAt, locale)}
        </p>
        {event.status !== "published" && (
          <p className="absolute inset-x-0 top-1/3 -rotate-6 border-y-2 border-ink bg-paper py-1 text-center font-extrabold text-stamp uppercase">
            {statuses(event.status)}
          </p>
        )}
      </div>
      <div className="leading-snug">
        {event.poster && <div className="text-lg leading-tight group-hover:underline">{title}</div>}
        <p className="font-semibold break-words">
          {event.city}, {formatTime(event.startsAt, locale)}
        </p>
        {event.doorPrice !== null && (
          <p className="text-sm">
            <DoorPrice price={event.doorPrice} />
          </p>
        )}
        <p className="text-sm break-words">{organisationName}</p>
      </div>
    </Link>
  );
}
