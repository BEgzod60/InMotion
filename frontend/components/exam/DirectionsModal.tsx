"use client";

const RW_DIRECTIONS = [
  "Har bir savol bitta qisqa matnga tegishli. Matnni o'qing va savolga eng mos javobni tanlang.",
  "Modul ichida savollar orasida erkin oldinga-orqaga yurishingiz mumkin.",
  "Matnni belgilash va izoh qo'shish uchun Highlights & Notes asbobidan foydalaning.",
];

const MATH_DIRECTIONS = [
  "Kalkulyator butun bo'lim davomida ruxsat etiladi.",
  "Ba'zi savollarda javobni o'zingiz yozasiz (SPR) — kasr yoki o'nli kasr kiriting.",
  "Formulalar uchun Reference varag'ini oching.",
];

export function DirectionsModal({
  section,
  onClose,
}: {
  section: string;
  onClose: () => void;
}) {
  const items = section === "math" ? MATH_DIRECTIONS : RW_DIRECTIONS;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl">
        <h2 className="mb-3 text-lg font-semibold">Directions</h2>
        <ul className="mb-4 flex list-disc flex-col gap-2 pl-5 text-sm text-gray-700">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
          <li>
            Vaqt tugaganda keyingi qismga avtomatik o&apos;tasiz — ishlatilmagan vaqt keyingi
            bo&apos;limga o&apos;tmaydi.
          </li>
        </ul>
        <button
          onClick={onClose}
          className="w-full rounded-lg bg-brand px-4 py-2 font-medium text-white"
        >
          Yopish
        </button>
      </div>
    </div>
  );
}
