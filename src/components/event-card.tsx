import type { InferSelectModel } from "drizzle-orm";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import type { event } from "@/db/schema";
import { formatShortDate, formatTime } from "@/lib/dates";
import { Link } from "./link";
import { DoorPrice } from "./practical-details";

type Props = { event: InferSelectModel<typeof event>; organisationName: string };

const inks = ["bg-flyer text-ink", "bg-brand text-paper", "bg-tangerine text-ink"];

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
        className={`relative aspect-5/7 overflow-hidden rounded-2xl transition-transform group-hover:-translate-y-1 motion-reduce:transition-none ${
          event.poster ? "bg-ink" : inks[parseInt(event.id[0], 16) % inks.length]
        }`}
      >
        {event.poster ? (
          <Image
            src={`/uploads/${event.poster}`}
            alt=""
            fill
            sizes="(min-width: 1024px) 264px, (min-width: 640px) 33vw, 50vw"
            className="object-contain"
          />
        ) : (
          <>
            <div aria-hidden className="grooves absolute inset-0" />
            <div className="relative flex h-full items-end p-3 text-3xl leading-none font-stretch-75% sm:text-4xl [&>h3]:line-clamp-6">
              {title}
            </div>
          </>
        )}
        <p className="absolute top-2 left-2 rounded-full bg-paper px-3 py-1 text-sm font-bold text-ink">
          {formatShortDate(event.startsAt, locale)}
        </p>
        {event.status !== "published" && (
          <p className="absolute inset-x-0 top-1/3 bg-stamp py-1.5 text-center font-bold text-paper">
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
