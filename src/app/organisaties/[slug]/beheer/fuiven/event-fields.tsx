import type { InferSelectModel } from "drizzle-orm";
import { Field } from "@/components/form";
import type * as schema from "@/db/schema";
import { toLocalInput } from "@/lib/dates";
import { provinces } from "@/lib/provinces";

export function EventFields({ event }: { event?: InferSelectModel<typeof schema.event> }) {
  return (
    <>
      <Field label="Titel" name="title" defaultValue={event?.title} maxLength={120} required />
      <label className="block space-y-1">
        <span className="font-semibold">Beschrijving</span>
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
        <img src={`/uploads/${event.poster}`} alt="Huidige affiche" className="max-h-64 rounded-lg border-2 border-ink" />
      )}
      <Field
        label={event?.poster ? "Nieuwe affiche" : "Affiche"}
        name="poster"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="min-h-11 w-full text-sm"
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Begin"
          name="startsAt"
          type="datetime-local"
          defaultValue={event && toLocalInput(event.startsAt)}
          required
        />
        <Field
          label="Einde"
          name="endsAt"
          type="datetime-local"
          defaultValue={event && toLocalInput(event.endsAt)}
          required
        />
      </div>
      <Field label="Zaal" name="venue" defaultValue={event?.venue} maxLength={120} required />
      <Field label="Straat en nummer" name="address" defaultValue={event?.address} maxLength={200} required />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Gemeente" name="city" defaultValue={event?.city} maxLength={80} required />
        <label className="block space-y-1">
          <span className="font-semibold">Provincie</span>
          <select name="province" defaultValue={event?.province ?? ""} required className="input">
            <option value="" disabled>
              Kies een provincie
            </option>
            {Object.entries(provinces).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Field
        label="Minimumleeftijd"
        name="minimumAge"
        type="number"
        min={1}
        max={99}
        defaultValue={event?.minimumAge ?? undefined}
        hint="Laat leeg als iedereen welkom is."
      />
    </>
  );
}

/** Saving comes first in the DOM, so Enter in a field never publishes. */
export function DraftButtons({ approved }: { approved: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <button className="button">Opslaan als concept</button>
      {approved ? (
        <button name="publish" value="yes" className="link min-h-12 cursor-pointer">
          Opslaan en publiceren
        </button>
      ) : (
        <p>Publiceren kan zodra een moderator jullie organisatie heeft goedgekeurd.</p>
      )}
    </div>
  );
}
