"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Message } from "@/components/form";
import { readEntries, unsent, writeEntries } from "@/lib/unsent-scans";

/** For someone who may not scan here (any more): removes what the phone still held and tells what was lost. */
export function LostScans({ eventId }: { eventId: string }) {
  const t = useTranslations("scan");
  const [lost, setLost] = useState(0);

  useEffect(() => {
    const entries = readEntries(eventId);
    if (!entries.length) return;
    writeEntries(eventId, []);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows, and only this once
    setLost(unsent(entries).length);
  }, [eventId]);

  return lost > 0 && <Message error>{t("lost", { count: lost })}</Message>;
}
