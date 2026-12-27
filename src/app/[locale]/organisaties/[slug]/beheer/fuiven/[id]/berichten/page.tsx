import { randomUUID } from "node:crypto";
import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Link } from "@/components/link";
import { pageTitle } from "@/i18n/page-title";
import { formatDateTime } from "@/lib/dates";
import { countRecipients, getEventMessages } from "@/lib/event-messages";
import { requireEvent } from "../../../access";
import { sendEventMessage } from "./actions";

export const generateMetadata = pageTitle("eventMessages");

type Props = PageProps<"/[locale]/organisaties/[slug]/beheer/fuiven/[id]/berichten">;

export default async function EventMessagesPage({ params }: Props) {
  const { slug, id } = await params;
  const { event } = await requireEvent(slug, id);
  const [locale, t, count, messages] = await Promise.all([
    getLocale(),
    getTranslations("eventMessages"),
    countRecipients(id),
    getEventMessages(id),
  ]);
  const isOpen = event.status === "published" && event.endsAt > new Date();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="space-y-2">
        <Link
          href={`/organisaties/${slug}/beheer/fuiven/${id}`}
          className="link inline-flex min-h-11 items-center break-words"
        >
          {event.title}
        </Link>
        <h1>{t("title")}</h1>
      </div>

      {!isOpen && <p>{t("closed")}</p>}
      {isOpen && <p>{t("recipients", { count })}</p>}
      {isOpen && count > 0 && (
        <ActionForm action={sendEventMessage.bind(null, slug, id)} confirm={t("confirm", { count })}>
          {/* A new key empties the form after a message was sent. */}
          <div key={messages[0]?.id} className="mb-2 space-y-4">
            <input type="hidden" name="id" value={randomUUID()} />
            <label className="block space-y-1">
              <span className="font-semibold">{t("text")}</span>
              <textarea name="text" className="input py-2" rows={6} maxLength={1000} required />
              <span className="block text-sm">{t("hint")}</span>
            </label>
            <button className="button">{t("send")}</button>
          </div>
        </ActionForm>
      )}

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">{t("sent")}</h2>
        {messages.length === 0 && <p>{t("none")}</p>}
        <ul className="divide-y-2 divide-ink/10">
          {messages.map(({ id, text, state, createdAt }) => (
            <li key={id} className="py-3">
              <p className="text-sm">{formatDateTime(createdAt, locale)}</p>
              {state !== "sent" && <p className="font-semibold">{t(state)}</p>}
              <p className="break-words whitespace-pre-wrap">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
