import type { Text } from "./text.ts";

export const viewers = {
  stranger: { nl: "Een onbekende, aangemeld of niet", en: "A stranger, signed in or not" },
  friend: { nl: "Een vriend", en: "A friend" },
  blocked: { nl: "Iemand die je blokkeerde, aangemeld", en: "Someone you blocked, signed in" },
  admin: { nl: "Een beheerder van een fuif waarvoor je een ticket hebt", en: "An admin of a party you have a ticket for" },
  door: { nl: "Een redacteur of scanner aan de deur van die fuif", en: "An editor or scanner at the door of that party" },
} satisfies Record<string, Text>;
export type Viewer = keyof typeof viewers;

export const facts = {
  username: { nl: "Je gebruikersnaam", en: "Your username" },
  name: { nl: "Je naam", en: "Your name" },
  photo: { nl: "Je profielfoto", en: "Your profile photo" },
  going: { nl: "Naar welke fuiven je gaat", en: "Which parties you are going to" },
  ticket: { nl: "Je ticket voor deze fuif", en: "Your ticket for this party" },
  email: { nl: "Je e-mailadres", en: "Your email address" },
} satisfies Record<string, Text>;
export type Fact = keyof typeof facts;

/** Follows visibleProfile and getRelation in the app. */
export function sees(viewer: Viewer, isPublic: boolean, fact: Fact): boolean {
  if (viewer === "blocked" || fact === "email") return false;
  const hasList = viewer === "admin" || viewer === "door";
  switch (fact) {
    case "username":
      return true;
    case "name":
      return isPublic || viewer === "friend" || hasList;
    case "photo":
      return isPublic || viewer === "friend";
    case "going":
      return viewer === "friend";
    case "ticket":
      return hasList;
  }
}
