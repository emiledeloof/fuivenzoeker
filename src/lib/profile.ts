type Profile = {
  id: string;
  name: string;
  username: string;
  image: string | null;
  isPublic: boolean;
};

export const BAD_NAME = "Vul een naam in van maximaal 80 tekens, zonder links. Zet een spatie na een punt.";

// Names end up in mails and page titles: no control characters, line breaks or characters that reverse text.
const UNPRINTABLE = /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u;
// Mail programs turn "site.be" into a link by themselves, so a dot directly before letters is out too. "K.S.A." stays fine.
const LINK = /:\/\/|www\.|\.\p{L}{2}/iu;

/** The trimmed name of a person or an organisation, or null when it is not usable. */
export function parseName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= 80 && !UNPRINTABLE.test(name) && !LINK.test(name) ? name : null;
}

/** Everything a visitor may see. Many users are minors, so a private profile gives strangers only the username. */
export function visibleProfile(profile: Profile, viewerId: string | undefined, isFriend = false) {
  const { username, name, image } = profile;
  return profile.isPublic || profile.id === viewerId || isFriend
    ? { username, name, image, isPrivate: false }
    : { username, name: null, image: null, isPrivate: true };
}
