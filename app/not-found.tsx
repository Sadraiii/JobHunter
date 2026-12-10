import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="h-page">Not found</p>
      <p className="mt-2 text-ink-2">That page doesn't exist, or it belongs to someone else.</p>
      <Link href="/" className="link mt-6 text-ink">
        Back to the overview
      </Link>
    </main>
  );
}
