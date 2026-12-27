"use client";

import { useParams } from "next/navigation";
import NotFound from "@/app/[locale]/not-found";
import { LostScans } from "./lost-scans";

export default function ScanNotFound() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="space-y-4">
      <NotFound />
      <LostScans eventId={id} />
    </div>
  );
}
