import { usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { BAD_NAME } from "./profile";

export const authClient = createAuthClient({ plugins: [usernameClient()] });

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mailadres of wachtwoord klopt niet.",
  EMAIL_NOT_VERIFIED: "Bevestig eerst je e-mailadres. We hebben je een nieuwe link gestuurd.",
  USERNAME_IS_ALREADY_TAKEN: "Deze gebruikersnaam is al bezet.",
  INVALID_USERNAME: "Gebruik enkel letters, cijfers, punten en lage streepjes in je gebruikersnaam.",
  USERNAME_TOO_SHORT: "Je gebruikersnaam moet minstens 3 tekens lang zijn.",
  USERNAME_TOO_LONG: "Je gebruikersnaam mag maximaal 30 tekens lang zijn.",
  INVALID_PROFILE: BAD_NAME,
  INVALID_EMAIL: "Dit e-mailadres klopt niet.",
  PASSWORD_TOO_SHORT: "Je wachtwoord moet minstens 8 tekens lang zijn.",
  PASSWORD_TOO_LONG: "Je wachtwoord mag maximaal 128 tekens lang zijn.",
  INVALID_TOKEN: "Deze link is verlopen of al gebruikt. Vraag een nieuwe aan.",
};

export function errorMessage(error: { code?: string; status: number }) {
  if (error.status === 429) return "Te veel pogingen. Wacht even en probeer opnieuw.";
  return messages[error.code ?? ""] ?? "Er ging iets mis. Probeer het opnieuw.";
}
