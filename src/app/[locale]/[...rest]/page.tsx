import { notFound } from "next/navigation";

export const instant = false; // nothing to show while loading, and checking for it logs an error on every visit

/** Every unknown address, so that it gets our own not-found page in the right language. */
export default function UnknownPage() {
  notFound();
}
