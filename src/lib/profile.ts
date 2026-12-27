type Profile = {
  id: string;
  name: string;
  username: string;
  image: string | null;
  isPublic: boolean;
};

export function parseName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= 80 ? name : null;
}

/** Everything a visitor may see. Many users are minors, so a private profile gives only the username. */
export function visibleProfile(profile: Profile, viewerId: string | undefined) {
  const { username, name, image } = profile;
  return profile.isPublic || profile.id === viewerId
    ? { username, name, image, isPrivate: false }
    : { username, name: null, image: null, isPrivate: true };
}
