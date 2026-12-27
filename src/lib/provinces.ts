import type { province } from "@/db/schema";

export const provinces: Record<(typeof province.enumValues)[number], string> = {
  antwerpen: "Antwerpen",
  brussel: "Brussel",
  henegouwen: "Henegouwen",
  limburg: "Limburg",
  luik: "Luik",
  luxemburg: "Luxemburg",
  namen: "Namen",
  "oost-vlaanderen": "Oost-Vlaanderen",
  "vlaams-brabant": "Vlaams-Brabant",
  "waals-brabant": "Waals-Brabant",
  "west-vlaanderen": "West-Vlaanderen",
};
