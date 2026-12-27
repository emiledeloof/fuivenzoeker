import { getLocale, getTranslations } from "next-intl/server";
import Form from "next/form";
import { Link } from "@/components/link";
import { languageTags, localePath } from "@/i18n/locales";
import { pageTitle } from "@/i18n/page-title";
import { formatDate, formatShortDate, formatTime, formatTimeWithZone } from "@/lib/dates";
import {
  countTakenThen,
  countWaiting,
  getArrivals,
  getEarlierParties,
  getTicketDays,
  getTotals,
} from "@/lib/statistics";
import { arrivalRows, daysBetween, MARGIN_HOURS, ticketRows } from "@/lib/statistics-rows";
import { requireEvent } from "../../../access";
import { BarTable } from "./bar-table";

export const generateMetadata = pageTitle("eventStatistics");

type Props = PageProps<"/[locale]/organisaties/[slug]/beheer/fuiven/[id]/statistieken">;

export default async function EventStatisticsPage({ params, searchParams }: Props) {
  const [{ slug, id }, { vergelijk }] = await Promise.all([params, searchParams]);
  const { event } = await requireEvent(slug, id);
  const now = new Date();
  const [locale, t, titles, totals, waiting, days, quarters, earlierParties] = await Promise.all([
    getLocale(),
    getTranslations("statistics"),
    getTranslations("titles"),
    getTotals(id),
    countWaiting(id),
    getTicketDays(id),
    getArrivals(id),
    getEarlierParties(event),
  ]);
  const { format } = new Intl.NumberFormat(languageTags[locale]);
  const started = event.startsAt <= now;
  const earlier = earlierParties.find((party) => party.id === vergelijk) ?? earlierParties.at(0);
  const [earlierTotals, takenThen] = earlier
    ? await Promise.all([getTotals(earlier.id), started ? null : countTakenThen(earlier, event, now)])
    : [null, null];

  const { types, door } = totals;
  const perDay = ticketRows(days);
  const arrivals = arrivalRows(quarters, event);
  const share = ({ scanned, total }: typeof door) => (total ? scanned / total : 0);
  const base = `/organisaties/${slug}/beheer/fuiven/${id}`;
  const heading = "text-2xl font-extrabold";
  const cell = "py-2 pl-3 text-right align-top";

  const comparison: [string, string, string][] = earlierTotals
    ? [
        ...(takenThen === null
          ? []
          : ([
              [t("takenThen", { days: daysBetween(now, event.startsAt) }), format(totals.taken), format(takenThen)],
            ] as [string, string, string][])),
        [t("totalTaken"), format(totals.taken), format(earlierTotals.taken)],
        [t("totalGivenBack"), format(totals.givenBack), format(earlierTotals.givenBack)],
        [t("totalPassedOn"), format(totals.passedOn), format(earlierTotals.passedOn)],
        [t("totalGoing"), format(totals.going), format(earlierTotals.going)],
        [t("totalLikes"), format(totals.likes), format(earlierTotals.likes)],
        [
          t("totalScanned"),
          t("scannedShare", { scanned: door.scanned, share: share(door) }),
          t("scannedShare", { scanned: earlierTotals.door.scanned, share: share(earlierTotals.door) }),
        ],
        [t("totalWalkIns"), format(door.walkIns), format(earlierTotals.door.walkIns)],
        [t("totalInside"), format(door.inside), format(earlierTotals.door.inside)],
      ]
    : [];

  return (
    <div className="mx-auto max-w-2xl space-y-10">
      <div className="space-y-2">
        <Link href={base} className="link inline-flex min-h-11 items-center break-words">
          {event.title}
        </Link>
        <h1>{titles("eventStatistics")}</h1>
      </div>

      <section className="space-y-4">
        <h2 className={heading}>{t("tickets")}</h2>
        <Numbers
          format={format}
          numbers={[
            ...(types.length > 0
              ? ([
                  [totals.taken, t("taken")],
                  [totals.free, t("free")],
                  [totals.givenBack, t("givenBack")],
                  [totals.passedOn, t("passedOn")],
                  [waiting, t("waiting")],
                ] as [number, string][])
              : []),
            [totals.going, t("going")],
            [totals.likes, t("likes")],
          ]}
        />
        {types.length === 0 && <p>{t("noTypes")}</p>}
        <p className="text-sm">{t("explanation")}</p>
        {types.length > 0 && (
          <table className="w-full tabular-nums">
            <caption className="pb-2 text-left text-lg font-bold">{t("perType")}</caption>
            <thead className="text-sm">
              <tr>
                <th scope="col" className="text-left">
                  {t("type")}
                </th>
                {[t("typeTaken"), t("typeFree"), t("typeGivenBack")].map((label) => (
                  <th key={label} scope="col" className="pl-3 text-right">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-ink/10">
              {types.map((type) => (
                <tr key={type.id}>
                  <th scope="row" className="py-2 text-left font-semibold wrap-anywhere">
                    {type.name}
                  </th>
                  <td className={cell}>{format(type.taken)}</td>
                  <td className={cell}>{format(type.capacity - type.taken)}</td>
                  <td className={cell}>{format(type.givenBack)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {types.length > 0 && perDay.rows.length === 0 && <p>{t("noneTaken")}</p>}
        {perDay.rows.length > 0 && (
          <>
            <BarTable
              format={format}
              caption={perDay.perWeek ? t("perWeek") : t("perDay")}
              headers={[perDay.perWeek ? t("week") : t("day"), t("amount")]}
              rows={perDay.rows.map(({ at, count }) => ({
                key: at.getTime(),
                label: formatShortDate(at, locale),
                count,
              }))}
            />
            <p className="text-sm">{t("perDayExplanation", { total: totals.taken + totals.givenBack })}</p>
          </>
        )}
      </section>

      <section className="space-y-4">
        <h2 className={heading}>{t("door")}</h2>
        {!started && door.inside === 0 ? (
          <p>{t("notStarted")}</p>
        ) : (
          <>
            <Numbers
              format={format}
              numbers={[
                [door.scanned, t("scanned", { total: door.total, share: share(door) })],
                [door.walkIns, t("walkIns")],
                [door.inside, t("inside")],
              ]}
            />
            <p className="text-sm">{t("leaving")}</p>
            {door.scanned === 0 && <p>{t("noneScanned")}</p>}
            {arrivals.rows.length > 0 && (
              <>
                <BarTable
                  format={format}
                  caption={arrivals.perHour ? t("perHour") : t("perQuarter")}
                  headers={[t("from"), t("amount")]}
                  rows={arrivals.rows.map(({ at, count }) => ({
                    key: at.getTime(),
                    label:
                      (arrivals.manyDays ? `${formatShortDate(at, locale)} ` : "") +
                      (arrivals.needsZone ? formatTimeWithZone : formatTime)(at, locale),
                    count,
                  }))}
                />
                <p className="text-sm">{t("arrivalsExplanation")}</p>
              </>
            )}
            {arrivals.elsewhere > 0 && (
              <p className="text-sm">{t("elsewhere", { count: arrivals.elsewhere, hours: MARGIN_HOURS })}</p>
            )}
          </>
        )}
      </section>

      {earlier && (
        <section className="space-y-4">
          <h2 className={heading}>{t("compare")}</h2>
          <Form action={localePath(locale, `${base}/statistieken`)} scroll={false} className="flex items-end gap-3">
            <label className="min-w-0 flex-1 space-y-1">
              <span className="font-semibold">{t("compareWith")}</span>
              <select key={earlier.id} name="vergelijk" defaultValue={earlier.id} className="input">
                {earlierParties.map(({ id, title, startsAt }) => (
                  <option key={id} value={id}>
                    {title}, {formatDate(startsAt, locale)}
                  </option>
                ))}
              </select>
            </label>
            <button className="button">{t("show")}</button>
          </Form>
          <table className="w-full tabular-nums">
            <thead className="align-bottom text-sm">
              <tr>
                <th scope="col" className="text-left">
                  {t("number")}
                </th>
                <th scope="col" className="pl-3 text-right">
                  {t("thisParty")}
                </th>
                <th scope="col" className="max-w-32 pl-3 text-right wrap-anywhere">
                  {earlier.title}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-ink/10">
              {comparison.map(([label, mine, theirs]) => (
                <tr key={label}>
                  <th scope="row" className="py-2 text-left font-normal">
                    {label}
                  </th>
                  <td className={cell}>{mine}</td>
                  <td className={cell}>{theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function Numbers({ numbers, format }: { numbers: [number, string][]; format: (value: number) => string }) {
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {numbers.map(([value, label]) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt>{label}</dt>
          <dd className="text-4xl font-extrabold">{format(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
