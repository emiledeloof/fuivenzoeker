type Props = { name: string; image?: string | null; className: string };

/** Decorative: always shown next to the name. */
export function Avatar({ name, image, className }: Props) {
  const shape = `${className} shrink-0 rounded-full border-2 border-ink`;
  if (image) {
    // Already resized on upload, so next/image has nothing to add.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/uploads/${image}`} alt="" className={`${shape} object-cover`} />;
  }
  return (
    <span aria-hidden className={`${shape} grid place-items-center bg-white font-extrabold`}>
      {name[0].toUpperCase()}
    </span>
  );
}
