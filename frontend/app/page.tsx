import Link from "next/link";

const BOT_URL = "https://t.me/prepfitbot";

const FEATURES = [
  {
    title: "Imtihon kuni hech narsa yangi bo'lmaydi",
    body: "Test ekrani, asboblar va ularning xatti-harakati haqiqiy digital SAT ilovasidagidek ishlaydi: taymer, Mark for Review, variantlarni chizib tashlash, Line Reader, kalkulyator va formulalar varag'i.",
    icon: "🖥",
  },
  {
    title: "To'liq adaptiv mock",
    body: "98 savol, 134 daqiqa, ikki bo'lim va 10 daqiqalik tanaffus. Birinchi modul natijangizga qarab ikkinchi modul oson yoki qiyin bo'ladi — xuddi haqiqiy imtihondagidek.",
    icon: "🎯",
  },
  {
    title: "Vaqt yo'qotgan joyingizni ko'rsatadi",
    body: "Natija sahifasi qaysi savolga haddan tashqari ko'p vaqt ketganini aniq aytadi: \"14-savol: 3 daq 40 s, o'rtacha 1 daq 10 s\". SAT'da vaqt — eng katta muammo.",
    icon: "⏱",
  },
  {
    title: "Har savolga o'zbekcha tushuntirish",
    body: "Nega aynan shu javob to'g'ri ekanini o'zbek tilida o'qiysiz. Xatolaringizni filtrlab, faqat ular ustida ishlashingiz mumkin.",
    icon: "💬",
  },
  {
    title: "Telegram ichida ishlaydi",
    body: "Hech narsa o'rnatish shart emas — botni oching va mashqni boshlang. Natijalar va eslatmalar ham Telegram'ga keladi.",
    icon: "📱",
  },
  {
    title: "Ustozlar uchun panel",
    body: "Ustoz o'z guruhining natijalarini, qaysi savollar hammaning vaqtini yeyayotganini va reytingni ko'radi.",
    icon: "👩‍🏫",
  },
];

const STEPS = [
  { n: 1, title: "Telegram'da botni oching", body: "@prepfitbot ga /start yuboring — ro'yxatdan o'tish 10 soniya." },
  { n: 2, title: "Mockni boshlang", body: "To'liq test 2 soat 14 daqiqa. Yarim yo'lda to'xtasangiz, aynan o'sha savoldan davom etasiz." },
  { n: 3, title: "Natijani tahlil qiling", body: "Ball, bo'limlar bo'yicha natija, vaqt tahlili va har savolga tushuntirish." },
];

const FAQ = [
  {
    q: "Bu rasmiy College Board ilovasimi?",
    a: "Yo'q. Biz mustaqil o'quv platformamiz. Test tuzilishi va asboblar College Board'ning ochiq ma'lumotlari asosida qayta ishlangan, lekin bu rasmiy ilova emas va u bilan bog'liq emas.",
  },
  {
    q: "Ball haqiqiy SAT bilan bir xilmi?",
    a: "Ball taxminiy. Biz 400–1600 shkalasida baho beramiz; pilot talabalarning haqiqiy SAT natijalari yig'ilgach, ball jadvali aniqlashtiriladi.",
  },
  {
    q: "Telefonda ishlaydimi?",
    a: "Ha. Telefonda matn va savol alohida tablarda ko'rinadi, kalkulyator va formulalar to'liq ekranda ochiladi, barcha tugmalar barmoq uchun qulay o'lchamda.",
  },
  {
    q: "Internet uzilsa javoblarim yo'qoladimi?",
    a: "Yo'q. Har bir javob darhol saqlanadi, aloqa uzilsa qurilmada navbatga olinadi va internet qaytganda yuboriladi. Taymer esa serverda yuradi.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <span className="text-xl font-bold tracking-tight">UPscore</span>
          <nav className="flex items-center gap-5 text-sm">
            <a href="#features" className="hidden text-gray-600 hover:text-gray-900 sm:block">
              Imkoniyatlar
            </a>
            <a href="#pricing" className="hidden text-gray-600 hover:text-gray-900 sm:block">
              Narx
            </a>
            <Link
              href="/app"
              className="rounded-lg bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark"
            >
              Boshlash
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-5xl px-5 py-16 text-center sm:py-24">
          <span className="inline-block rounded-full bg-brand/10 px-3 py-1 text-sm font-medium text-brand">
            O&apos;zbekistondagi SAT mock platformasi
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Imtihon kuni hech narsa yangi bo&apos;lmasin
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-gray-600">
            UPscore — digital SAT&apos;ning haqiqiy tuzilishi, asboblari va vaqt bosimini
            takrorlaydigan mock testlar. Har savolga o&apos;zbekcha tushuntirish va vaqtni
            qayerda yo&apos;qotayotganingizni ko&apos;rsatadigan tahlil bilan.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/app"
              className="w-full rounded-lg bg-brand px-6 py-3 font-medium text-white hover:bg-brand-dark sm:w-auto"
            >
              Bepul mockni boshlash
            </Link>
            <a
              href={BOT_URL}
              target="_blank"
              rel="noreferrer"
              className="w-full rounded-lg border border-gray-300 px-6 py-3 font-medium text-gray-800 hover:bg-gray-50 sm:w-auto"
            >
              Telegram&apos;da ochish
            </a>
          </div>
          <p className="mt-4 text-sm text-gray-500">
            Karta kerak emas · Birinchi mock bepul
          </p>

          <dl className="mx-auto mt-14 grid max-w-2xl grid-cols-3 gap-4 border-t border-gray-100 pt-8">
            {[
              ["98", "savol"],
              ["134", "daqiqa"],
              ["400–1600", "ball shkalasi"],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="text-2xl font-bold sm:text-3xl">{value}</dt>
                <dd className="text-sm text-gray-500">{label}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-gray-100 bg-gray-50/60 py-16 sm:py-20">
          <div className="mx-auto max-w-5xl px-5">
            <h2 className="text-center text-3xl font-bold tracking-tight">
              Nega UPscore?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-center text-gray-600">
              Ko&apos;pchilik mocklar faqat savol beradi. Biz imtihon muhitini va vaqt
              boshqaruvini o&apos;rgatamiz.
            </p>
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="rounded-xl border border-gray-200 bg-white p-6">
                  <div className="text-2xl" aria-hidden>
                    {f.icon}
                  </div>
                  <h3 className="mt-3 font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-5xl px-5">
            <h2 className="text-center text-3xl font-bold tracking-tight">Qanday ishlaydi</h2>
            <ol className="mt-12 grid gap-8 sm:grid-cols-3">
              {STEPS.map((s) => (
                <li key={s.n}>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-lg font-bold text-white">
                    {s.n}
                  </div>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-gray-100 bg-gray-50/60 py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-5">
            <h2 className="text-center text-3xl font-bold tracking-tight">Narxlar</h2>
            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-white p-6">
                <h3 className="font-semibold">Bepul</h3>
                <div className="mt-2 text-3xl font-bold">0 so&apos;m</div>
                <ul className="mt-5 flex flex-col gap-2 text-sm text-gray-700">
                  <li>✓ Bitta to&apos;liq adaptiv mock</li>
                  <li>✓ Ball va bo&apos;limlar bo&apos;yicha natija</li>
                  <li>✓ Vaqt tahlili</li>
                  <li>✓ Barcha test asboblari</li>
                </ul>
                <Link
                  href="/app"
                  className="mt-6 block rounded-lg border border-gray-300 px-4 py-2.5 text-center font-medium hover:bg-gray-50"
                >
                  Boshlash
                </Link>
              </div>

              <div className="rounded-xl border-2 border-brand bg-white p-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">To&apos;liq kurs</h3>
                  <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
                    Tez orada
                  </span>
                </div>
                <div className="mt-2 text-3xl font-bold">
                  — <span className="text-base font-normal text-gray-500">/ oy</span>
                </div>
                <ul className="mt-5 flex flex-col gap-2 text-sm text-gray-700">
                  <li>✓ Barcha mock testlar</li>
                  <li>✓ Har savolga o&apos;zbekcha tushuntirish</li>
                  <li>✓ Shaxsiy temp bo&apos;yicha tavsiyalar</li>
                  <li>✓ Ustoz guruhida reyting</li>
                </ul>
                <a
                  href={BOT_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 block rounded-lg bg-brand px-4 py-2.5 text-center font-medium text-white hover:bg-brand-dark"
                >
                  Narx e&apos;lon qilinganda xabar berish
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-5">
            <h2 className="text-center text-3xl font-bold tracking-tight">
              Ko&apos;p so&apos;raladigan savollar
            </h2>
            <div className="mt-10 flex flex-col gap-4">
              {FAQ.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-lg border border-gray-200 p-4 open:bg-gray-50"
                >
                  <summary className="cursor-pointer list-none font-medium marker:content-none">
                    <span className="flex items-center justify-between gap-3">
                      {item.q}
                      <span className="text-gray-400 group-open:rotate-180">▾</span>
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-gray-600">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-gray-100 bg-brand py-14">
          <div className="mx-auto max-w-3xl px-5 text-center">
            <h2 className="text-3xl font-bold text-white">Birinchi mockni bugun yeching</h2>
            <p className="mt-3 text-white/80">
              Qancha erta boshlasangiz, imtihon kunigacha shuncha ko&apos;p mashq qilasiz.
            </p>
            <Link
              href="/app"
              className="mt-7 inline-block rounded-lg bg-white px-6 py-3 font-medium text-brand hover:bg-gray-100"
            >
              Bepul boshlash
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 py-8">
        <div className="mx-auto max-w-5xl px-5 text-center text-sm text-gray-500">
          <div className="mb-3 flex justify-center gap-5">
            <a href={BOT_URL} target="_blank" rel="noreferrer" className="hover:text-gray-900">
              Telegram
            </a>
            <Link href="/app" className="hover:text-gray-900">
              Kirish
            </Link>
            <Link href="/admin" className="hover:text-gray-900">
              Admin
            </Link>
          </div>
          <p className="mx-auto max-w-2xl text-xs leading-relaxed text-gray-400">
            SAT is a registered trademark of College Board, which is not affiliated with, and does
            not endorse, this platform.
          </p>
          <p className="mt-2 text-xs text-gray-400">© {new Date().getFullYear()} UPscore</p>
        </div>
      </footer>
    </div>
  );
}
