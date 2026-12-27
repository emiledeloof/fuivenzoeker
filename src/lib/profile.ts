type Profile = {
  id: string;
  name: string;
  username: string;
  image: string | null;
  isPublic: boolean;
  bannedAt: Date | null;
};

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

/**
 * Everything a visitor may see. Many users are minors, so a private profile gives strangers only the username.
 * An account that a moderator blocked gives friends no more than that either.
 */
export function visibleProfile(profile: Profile, viewerId: string | undefined, isFriend = false) {
  const { username, name, image } = profile;
  return profile.id === viewerId || (!profile.bannedAt && (profile.isPublic || isFriend))
    ? { username, name, image, isPrivate: false }
    : { username, name: null, image: null, isPrivate: true };
}
