import type { InferSelectModel } from "drizzle-orm";
import { useLocale, useTranslations } from "next-intl";
import type { event } from "@/db/schema";
import { formatPrice } from "@/lib/price";

type Event = InferSelectModel<typeof event>;

export function DoorPrice({ price }: { price: number }) {
  const t = useTranslations("practical");
  const locale = useLocale();
  return price === 0 ? t("free") : t("atDoor", { price: formatPrice(price, locale) });
}

/** Rows for the <dl> of the party page, only for what the organisation filled in. */
export function PracticalDetails({ event }: { event: Event }) {
  const t = useTranslations("practical");
  const { doorPrice, doorPayment, cloakroom, transport } = event;
  return (
    <>
      {doorPrice !== null && (
        <div>
          <dt>{t("entry")}</dt>
          <dd>
            <span className="block text-xl font-extrabold">
              <DoorPrice price={doorPrice} />
            </span>
            {doorPrice > 0 && t("notOnline")}
          </dd>
        </div>
      )}
      {doorPayment && (
        <div>
          <dt>{t("payment")}</dt>
          <dd>{t(doorPayment)}</dd>
        </div>
      )}
      {cloakroom && (
        <div>
          <dt>{t("cloakroom")}</dt>
          <dd className="break-words">{cloakroom}</dd>
        </div>
      )}
      {transport && (
        <div>
          <dt>{t("transport")}</dt>
          <dd className="break-words whitespace-pre-line">{transport}</dd>
        </div>
      )}
    </>
  );
}
