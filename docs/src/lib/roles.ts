import { canEdit } from "../../../src/lib/roles.ts";
import type { Text } from "./text.ts";

export const roles = {
  admin: { nl: "Beheerder", en: "Admin" },
  editor: { nl: "Redacteur", en: "Editor" },
  scanner: { nl: "Scanner", en: "Scanner" },
  none: { nl: "Geen lid", en: "Not a member" },
} satisfies Record<string, Text>;
export type Role = keyof typeof roles;

export const states = {
  waiting: { nl: "Concept, de organisatie wacht nog op goedkeuring", en: "Draft, the organisation still waits for approval" },
  draft: { nl: "Concept", en: "Draft" },
  published: { nl: "Gepubliceerd", en: "Published" },
  past: { nl: "Voorbij", en: "Over" },
  cancelled: { nl: "Geannuleerd", en: "Cancelled" },
} satisfies Record<string, Text>;
export type State = keyof typeof states;

type Action = {
  what: Text;
  /** Whether the role may do this at all. */
  role: (role: Role) => boolean;
  /** Why it does not work in this state, for someone whose role is fine. */
  refused?: Partial<Record<State, Text>>;
};

const isMember = (role: Role) => role !== "none";
const isEditor = (role: Role) => role !== "none" && canEdit(role);
const isAdmin = (role: Role) => role === "admin";

const isCancelled = { nl: "De fuif is geannuleerd.", en: "The party has been cancelled." };
const isDraft = { nl: "De fuif is nog niet gepubliceerd.", en: "The party has not been published yet." };
const isPublished = { nl: "De fuif is al gepubliceerd.", en: "The party has already been published." };

export const actions: Action[] = [
  { what: { nl: "Een nieuwe fuif maken", en: "Create a new party" }, role: isEditor },
  { what: { nl: "Deze fuif kopiëren", en: "Copy this party" }, role: isEditor },
  {
    what: { nl: "Deze fuif aanpassen", en: "Change this party" },
    role: isEditor,
    refused: { cancelled: isCancelled },
  },
  {
    what: { nl: "Deze fuif publiceren", en: "Publish this party" },
    role: isEditor,
    refused: {
      waiting: {
        nl: "Een moderator moet de organisatie eerst goedkeuren.",
        en: "A moderator has to approve the organisation first.",
      },
      published: isPublished,
      past: isPublished,
      cancelled: isCancelled,
    },
  },
  { what: { nl: "Tickettypes maken en aanpassen", en: "Create and change ticket types" }, role: isEditor },
  {
    what: { nl: "Tickets scannen en gasten op naam zoeken", en: "Scan tickets and look up guests by name" },
    role: isMember,
    refused: { waiting: isDraft, draft: isDraft, cancelled: isCancelled },
  },
  { what: { nl: "De volledige gastenlijst zien en downloaden", en: "See and download the full guest list" }, role: isAdmin },
  { what: { nl: "De statistieken van deze fuif zien", en: "See the statistics of this party" }, role: isEditor },
  {
    what: { nl: "Een bericht sturen naar iedereen die komt", en: "Send a message to everyone who is going" },
    role: isEditor,
    refused: {
      waiting: isDraft,
      draft: isDraft,
      past: { nl: "De fuif is voorbij.", en: "The party is over." },
      cancelled: isCancelled,
    },
  },
  {
    what: { nl: "Deze fuif annuleren", en: "Cancel this party" },
    role: isAdmin,
    refused: {
      waiting: { nl: "Een concept annuleer je niet, je verwijdert het.", en: "You do not cancel a draft, you delete it." },
      draft: { nl: "Een concept annuleer je niet, je verwijdert het.", en: "You do not cancel a draft, you delete it." },
      past: { nl: "De fuif is voorbij.", en: "The party is over." },
      cancelled: { nl: "De fuif is al geannuleerd.", en: "The party has already been cancelled." },
    },
  },
  {
    what: { nl: "Dit concept verwijderen", en: "Delete this draft" },
    role: isAdmin,
    refused: {
      published: { nl: "Enkel een concept kan weg. Annuleer de fuif.", en: "Only a draft can go. Cancel the party." },
      past: { nl: "Enkel een concept kan weg.", en: "Only a draft can go." },
      cancelled: { nl: "Enkel een concept kan weg.", en: "Only a draft can go." },
    },
  },
  {
    what: { nl: "Leden uitnodigen, rollen aanpassen, leden verwijderen", en: "Invite members, change roles, remove members" },
    role: isAdmin,
  },
  {
    what: { nl: "Naam, beschrijving en logo van de organisatie aanpassen", en: "Change the name, description and logo of the organisation" },
    role: isAdmin,
  },
  {
    what: { nl: "De organisatie verwijderen", en: "Delete the organisation" },
    role: isAdmin,
    refused: {
      published: { nl: "Annuleer eerst de komende fuiven.", en: "Cancel the upcoming parties first." },
    },
  },
  { what: { nl: "De organisatie verlaten", en: "Leave the organisation" }, role: isMember },
];

/** Null when it is allowed, otherwise the reason. */
export function refusal(action: Action, role: Role, state: State): Text | null {
  if (!action.role(role)) {
    const allowed = (["admin", "editor", "scanner"] as const).filter(action.role);
    if (role === "none") return { nl: "Dit is enkel voor leden.", en: "This is for members only." };
    const list = (lang: keyof Text, and: string) => allowed.map((r) => roles[r][lang].toLowerCase()).join(` ${and} `);
    return { nl: `Dit is enkel voor: ${list("nl", "en")}.`, en: `Only for: ${list("en", "and")}.` };
  }
  return action.refused?.[state] ?? null;
}
