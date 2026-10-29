/** Human-readable text for the action codes written to the audit log. */
const LABELS: Record<string, string> = {
  "test.create": "Yangi imtihon yaratdi",
  "test.update": "Imtihonni o'zgartirdi",
  "test.duplicate": "Imtihondan nusxa oldi",
  "category.create": "Kategoriya qo'shdi",
  "category.update": "Kategoriyani o'zgartirdi",
  "category.delete": "Kategoriyani o'chirdi",
  "category.reorder": "Kategoriyalar tartibini o'zgartirdi",
  "language.create": "Til qo'shdi",
  "language.update": "Tilni o'zgartirdi",
  "language.delete": "Tilni o'chirdi",
  "course.create": "Kurs qo'shdi",
  "course.update": "Kursni o'zgartirdi",
  "course_module.delete": "Kurs modulini o'chirdi",
  "lesson.delete": "Darsni o'chirdi",
  "plan.create": "Tarif qo'shdi",
  "plan.update": "Tarifni o'zgartirdi",
  "plan.delete": "Tarifni o'chirdi",
  "user.role_change": "Foydalanuvchi rolini o'zgartirdi",
  "import.upload": "AI import uchun fayl yukladi",
  "import.confirm": "AI importni tasdiqladi",
  "settings.update": "Sozlamalarni o'zgartirdi",
};

export function describeAction(action: string): string {
  return LABELS[action] ?? action;
}

/** "3 daqiqa oldin", "kecha", or the date for anything older than a week. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "hozirgina";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} daqiqa oldin`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} soat oldin`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "kecha";
  if (days < 7) return `${days} kun oldin`;
  return new Date(iso).toLocaleDateString("uz-UZ", { day: "numeric", month: "short" });
}
