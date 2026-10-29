import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";

const POINTS = [
  {
    title: "Imtihon kuni hech narsa yangi bo'lmaydi",
    body: "Test ekrani, taymer, Mark for Review, variantlarni chizib tashlash, Line Reader, grafik kalkulyator va formulalar varag'i — hammasi haqiqiy digital imtihondagidek ishlaydi.",
  },
  {
    title: "To'liq adaptiv mock",
    body: "Birinchi modul natijangizga qarab ikkinchi modul oson yoki qiyin bo'ladi — xuddi haqiqiy SAT'dagidek.",
  },
  {
    title: "Vaqt yo'qotgan joyingizni ko'rsatadi",
    body: "Natija sahifasi qaysi savolga haddan tashqari ko'p vaqt ketganini aniq aytadi.",
  },
  {
    title: "Har savolga o'zbekcha tushuntirish",
    body: "Nega aynan shu javob to'g'ri ekanini o'zbek tilida o'qiysiz.",
  },
];

export default function AboutPage() {
  return (
    <div>
      <PageHeader
        icon="Sparkles"
        title="Platforma haqida"
        description="UPscore — 10–20 yoshdagi o'quvchilar uchun imtihonga tayyorgarlik platformasi."
      />

      <div className="grid gap-4 md:grid-cols-2">
        {POINTS.map((point) => (
          <article key={point.title} className="card p-6">
            <h2 className="font-semibold text-ink">{point.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{point.body}</p>
          </article>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/app/tests" className="btn-primary focusable">
          Testlarni ko&apos;rish
        </Link>
        <Link href="/app/courses" className="btn-ghost focusable">
          Kurslar
        </Link>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-muted">
        SAT is a registered trademark of College Board, which is not affiliated with, and does not
        endorse, this platform.
      </p>
    </div>
  );
}
