import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-semibold">UPscore</h1>
      <p className="text-gray-600">
        SAT mock test platformasi — frontend skeleton tayyor. Keyingi qadam: test
        ekrani (yuqori panel / ish maydoni / pastki panel) va Telegram mini app.
      </p>
      <Link
        href="/admin"
        className="rounded bg-brand px-4 py-2 text-sm text-white hover:bg-brand-dark"
      >
        Admin panel
      </Link>
    </main>
  );
}
