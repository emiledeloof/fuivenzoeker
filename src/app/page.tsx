import Link from "next/link";
import { getSession } from "@/lib/auth";

export default async function Home() {
  const session = await getSession();
  return (
    <div className="max-w-xl space-y-6 py-8">
      <h1 className="text-6xl sm:text-7xl">Waar is de fuif?</h1>
      <p className="text-lg">
        Binnenkort vind je hier de fuiven van jeugdverenigingen in je buurt, en zie je welke
        vrienden er ook naartoe gaan.
      </p>
      {session ? (
        <Link href={`/u/${session.user.username}`} className="button">
          Bekijk je profiel
        </Link>
      ) : (
        <Link href="/registreren" className="button">
          Maak je account
        </Link>
      )}
    </div>
  );
}
