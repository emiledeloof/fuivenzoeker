import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1>Deze pagina bestaat niet</h1>
      <Link href="/" className="link">
        Naar de startpagina
      </Link>
    </div>
  );
}
