import type { InferSelectModel } from "drizzle-orm";
import { useLocale, useTranslations } from "next-intl";
import { Field, RemoveImage } from "@/components/form";
import { doorPayment, province, type event as eventTable } from "@/db/schema";
import { toLocalInput } from "@/lib/dates";
import { toPriceInput } from "@/lib/price";

type Event = InferSelectModel<typeof eventTable>;

/** A copy has no start and end yet. */
export function EventFields({ event }: { event?: Omit<Event, "startsAt" | "endsAt"> & Partial<Event> }) {
  const t = useTranslations("eventForm");
  const provinces = useTranslations("provinces");
  const practical = useTranslations("practical");
  const locale = useLocale();
  return (
    <>
      <Field label={t("title")} name="title" defaultValue={event?.title} maxLength={120} required />
      <label className="block space-y-1">
        <span className="font-semibold">{t("description")}</span>
        <textarea
          name="description"
          defaultValue={event?.description}
          maxLength={5000}
          rows={8}
          className="input py-2"
        />
      </label>
      {event?.poster && (
        // Already resized on upload, so next/image has nothing to add.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/uploads/${event.poster}`}
          alt={t("currentPoster")}
          className="max-h-64 rounded-2xl border border-ink/15"
        />
      )}
      <Field
        label={event?.poster ? t("newPoster") : t("poster")}
        name="poster"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="min-h-11 w-full text-sm"
      />
      {event?.poster && <RemoveImage field="poster" label={t("removePoster")} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label={t("start")}
          name="startsAt"
          type="datetime-local"
          defaultValue={event?.startsAt && toLocalInput(event.startsAt)}
          required
        />
        <Field
          label={t("end")}
          name="endsAt"
          type="datetime-local"
          defaultValue={event?.endsAt && toLocalInput(event.endsAt)}
          required
        />
      </div>
      <Field label={t("venue")} name="venue" defaultValue={event?.venue} maxLength={120} required />
      <Field label={t("address")} name="address" defaultValue={event?.address} maxLength={200} required />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("city")} name="city" defaultValue={event?.city} maxLength={80} required />
        <label className="block space-y-1">
          <span className="font-semibold">{t("province")}</span>
          <select name="province" defaultValue={event?.province ?? ""} required className="input">
            <option value="" disabled>
              {t("chooseProvince")}
            </option>
            {province.enumValues.map((value) => (
              <option key={value} value={value}>
                {provinces(value)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Field
        label={t("minimumAge")}
        name="minimumAge"
        type="number"
        min={1}
        max={99}
        defaultValue={event?.minimumAge ?? undefined}
        hint={t("minimumAgeHint")}
      />
      <Field
        label={t("doorPrice")}
        name="doorPrice"
        inputMode="decimal"
        maxLength={10}
        defaultValue={typeof event?.doorPrice === "number" ? toPriceInput(event.doorPrice, locale) : undefined}
        hint={t("doorPriceHint")}
      />
      <label className="block space-y-1">
        <span className="font-semibold">{t("doorPayment")}</span>
        <select name="doorPayment" defaultValue={event?.doorPayment ?? ""} className="input">
          <option value="">{t("paymentUnknown")}</option>
          {doorPayment.enumValues.map((value) => (
            <option key={value} value={value}>
              {practical(value)}
            </option>
          ))}
        </select>
      </label>
      <Field
        label={t("cloakroom")}
        name="cloakroom"
        defaultValue={event?.cloakroom}
        maxLength={100}
        hint={t("cloakroomHint")}
      />
      <label className="block space-y-1">
        <span className="font-semibold">{t("transport")}</span>
        <textarea name="transport" defaultValue={event?.transport} maxLength={500} rows={3} className="input py-2" />
        <span className="block text-sm">{t("transportHint")}</span>
      </label>
    </>
  );
}

/** Saving comes first in the DOM, so Enter in a field never publishes. */
export function DraftButtons({ approved }: { approved: boolean }) {
  const t = useTranslations("eventForm");
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <button className="button">{t("saveDraft")}</button>
      {approved ? (
        <button name="publish" value="yes" className="link min-h-12 cursor-pointer">
          {t("publish")}
        </button>
      ) : (
        <p>{t("publishLater")}</p>
      )}
    </div>
  );
}
