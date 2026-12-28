import { and, asc, eq, gt, gte, ilike, lt, or } from "drizzle-orm";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { EventCard } from "@/components/event-card";
import { Link } from "@/components/link";
import Loading from "@/components/loading";
import { db } from "@/db";
import { event, organisation, province } from "@/db/schema";
import { containing, parseFilters } from "./feed-filters";

const PAGE_SIZE = 24;

export default function Home({ searchParams }: PageProps<"/[locale]">) {
  const t = useTranslations("feed");
  return (
    <>
      <h1 className="brand band -mt-10 pt-8 pb-5 text-6xl sm:pt-14 sm:text-8xl">{t("title")}</h1>
      <Suspense
        fallback={
          <div className="brand band pb-10">
            <Loading />
          </div>
        }
      >
        <Feed searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Feed({ searchParams }: Pick<PageProps<"/[locale]">, "searchParams">) {
  const [params, t, provinces] = await Promise.all([
    searchParams,
    getTranslations("feed"),
    getTranslations("provinces"),
  ]);
  await connection(); // the current time below may not end up in the prerendered page
  const now = new Date();
  const { q, page, when, date, from, until } = parseFilters(params, now);
  const where = province.enumValues.find((value) => value === params.provincie);

  const rows = await db
    .select({ event, organisationName: organisation.name })
    .from(event)
    .innerJoin(organisation, eq(organisation.id, event.organisationId))
    .where(
      and(
        eq(event.status, "published"),
        gt(event.endsAt, now),
        from ? gte(event.startsAt, from) : undefined,
        until ? lt(event.startsAt, until) : undefined,
        where && eq(event.province, where),
        // Every word has to match somewhere, so "ksa leuven" finds a KSA in Leuven.
        ...q
          .split(/\s+/)
          .map((word) =>
            or(
              ilike(event.title, containing(word)),
              ilike(organisation.name, containing(word)),
              ilike(event.city, containing(word)),
            ),
          ),
      ),
    )
    .orderBy(asc(event.startsAt), asc(event.id))
    .limit(PAGE_SIZE + 1) // one extra tells whether there is a next page
    .offset((page - 1) * PAGE_SIZE);

  const filters = { q, wanneer: when, vanaf: date, provincie: where ?? "" };
  const active = [date, where].filter(Boolean).length;
  const isFiltered = Boolean(q || when) || active > 0;
  const feedLink = (changes: Record<string, string>) => {
    const filled = Object.entries({ ...filters, ...changes });
    return `/?${new URLSearchParams(filled.filter(([, value]) => value))}`;
  };

  const pageLink = (target: number) => feedLink({ pagina: target > 1 ? String(target) : "" });
  const periods = { "": t("anyDate"), weekend: t("weekend"), maand: t("month") };

  return (
    <>
      <div className="brand band space-y-3 pb-6">
        {/* The key resets the inputs when a link changes the filters. */}
        <form key={JSON.stringify(filters)} role="search" className="max-w-3xl space-y-1">
          {when && <input type="hidden" name="wanneer" value={when} />}
          <div className="flex gap-2">
            <input
              type="search"
              name="q"
              defaultValue={q}
              maxLength={80}
              aria-label={t("searchLabel")}
              placeholder={t("searchPlaceholder")}
              className="input min-w-0 rounded-full border-transparent px-5"
            />
            <button className="button">{t("search")}</button>
          </div>
          <details open={active > 0}>
            <summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold underline underline-offset-4">
              {t("filters")}
              {active > 0 && ` (${active})`}
            </summary>
            <div className="grid gap-3 pt-1 pb-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="font-semibold">{t("fromDate")}</span>
                <input type="date" name="vanaf" defaultValue={date} className="input" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{t("province")}</span>
                <select name="provincie" defaultValue={where ?? ""} className="input">
                  <option value="">{t("anyProvince")}</option>
                  {province.enumValues.map((value) => (
                    <option key={value} value={value}>
                      {provinces(value)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>
        </form>
        <nav aria-label={t("when")} className="flex flex-wrap gap-2">
          {Object.entries(periods).map(([value, label]) => (
            <Link
              key={value}
              href={feedLink({ wanneer: value, vanaf: "" })}
              aria-current={!date && when === value ? "true" : undefined}
              className="inline-flex min-h-11 items-center rounded-full border border-paper/60 px-4 font-semibold hover:border-paper aria-[current]:border-paper aria-[current]:bg-paper aria-[current]:text-ink"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="space-y-8 pt-8">
        {rows.length > 0 ? (
          <section aria-label={t("results")}>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
              {rows.slice(0, PAGE_SIZE).map((row) => (
                <li key={row.event.id}>
                  <EventCard {...row} />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <div className="space-y-3 rounded-2xl border-2 border-dashed border-ink/25 p-6">
            <h2 className="text-3xl">{isFiltered || page > 1 ? t("noneFound") : t("nonePlanned")}</h2>
            {isFiltered || page > 1 ? (
              <Link href="/" className="link inline-flex min-h-11 items-center">
                {t("showAll")}
              </Link>
            ) : (
              <p>
                {t.rich("beFirst", {
                  link: (text) => (
                    <Link href="/organisaties" className="link">
                      {text}
                    </Link>
                  ),
                })}
              </p>
            )}
          </div>
        )}

        {(page > 1 || rows.length > PAGE_SIZE) && (
          <nav aria-label={t("pages")} className="flex justify-between gap-4">
            {page > 1 && (
              <Link href={pageLink(page - 1)} className="link flex min-h-11 items-center">
                {t("previous")}
              </Link>
            )}
            {rows.length > PAGE_SIZE && (
              <Link href={pageLink(page + 1)} className="link ml-auto flex min-h-11 items-center">
                {t("next")}
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
