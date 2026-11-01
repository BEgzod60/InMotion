import type { Lang } from "./messages";

/**
 * Names and descriptions that come from the database (directions, subjects,
 * topics). The backend stores one language, so known ones are translated
 * here by their Uzbek text; anything unknown is shown as stored.
 * Row: [English, Russian].
 */
const CONTENT: Record<string, readonly [string, string]> = {
  "Milliy sertifikat": ["National certificate", "Национальный сертификат"],
  "Tillar": ["Languages", "Языки"],
  "IELTS": ["IELTS", "IELTS"],
  "SAT": ["SAT", "SAT"],
  "DTM": ["DTM", "DTM"],
  "Olimpiadalar": ["Olympiads", "Олимпиады"],
  "Fizika": ["Physics", "Физика"],
  "Matematika": ["Mathematics", "Математика"],
  "Ingliz tili": ["English", "Английский язык"],
  "Tarix": ["History", "История"],
  "Geografiya": ["Geography", "География"],
  "Biologiya": ["Biology", "Биология"],
  "Kimyo": ["Chemistry", "Химия"],
  "O'zbek tili": ["Uzbek language", "Узбекский язык"],
  "Rus tili": ["Russian language", "Русский язык"],
  "Huquqshunoslik": ["Law", "Правоведение"],
  "Musiqa madaniyati": ["Music culture", "Музыкальная культура"],
  "Ona tili": ["Native language", "Родной язык"],
  "Milliy sertifikat imtihonlariga tayyorgarlik.": ["Preparation for national certificate exams.", "Подготовка к экзаменам национального сертификата."],
  "Chet tillari bo'yicha testlar va kurslar.": ["Tests and courses in foreign languages.", "Тесты и курсы по иностранным языкам."],
  "IELTS Academic va General Training.": ["IELTS Academic and General Training.", "IELTS Academic и General Training."],
  "Digital SAT adaptiv mock testlari.": ["Digital SAT adaptive mock tests.", "Адаптивные пробные тесты Digital SAT."],
  "Fan olimpiadalariga tayyorgarlik.": ["Preparation for subject olympiads.", "Подготовка к предметным олимпиадам."],
  "Mexanika": ["Mechanics", "Механика"],
  "optika": ["Optics", "Оптика"],
  "Algebra": ["Algebra", "Алгебра"],
  "geometriya": ["Geometry", "Геометрия"],
  "Grammar": ["Grammar", "Грамматика"],
  "vocabulary": ["Vocabulary", "Лексика"],
  "O'zbekiston": ["Uzbekistan", "Узбекистан"],
  "jahon tarixi": ["World history", "Всемирная история"],
  "Fizik": ["Physical", "Физическая"],
  "iqtisodiy": ["Economic", "Экономическая"],
  "Botanika": ["Botany", "Ботаника"],
  "zoologiya": ["Zoology", "Зоология"],
  "Anorganik": ["Inorganic", "Неорганическая"],
  "organik": ["Organic", "Органическая"],
  "Grammatika": ["Grammar", "Грамматика"],
  "adabiyot": ["Literature", "Литература"],
  "Davlat va huquq nazariyasi": ["Theory of state and law", "Теория государства и права"],
  "konstitutsiya": ["Constitution", "Конституция"],
  "Musiqa nazariyasi": ["Music theory", "Теория музыки"],
  "o'zbek musiqa merosi": ["Uzbek musical heritage", "Узбекское музыкальное наследие"],
  "Reading": ["Reading", "Чтение"],
  "Listening": ["Listening", "Аудирование"],
  "Writing": ["Writing", "Письмо"],
  "Speaking": ["Speaking", "Говорение"],
  "Mathematics": ["Mathematics", "Математика"],
  "Reading and Writing": ["Reading and Writing", "Чтение и письмо"],
  "Natijalar": ["Results", "Результаты"],
  "Natijalarim": ["My results", "Мои результаты"],
  "Bosh sahifa": ["Home", "Главная"],
  "Imtihonlar": ["Exams", "Экзамены"],
  "Kurslar": ["Courses", "Курсы"],
  "Testlar": ["Tests", "Тесты"],
  "Jonli darslar": ["Live lessons", "Живые уроки"],
  "Sertifikatlar": ["Certificates", "Сертификаты"],
  "Savollar banki": ["Question bank", "Банк вопросов"],
  "Bildirishnomalar": ["Notifications", "Уведомления"],
  "To'lovlar": ["Payments", "Платежи"],
  "Sozlamalar": ["Settings", "Настройки"],
  "Profil": ["Profile", "Профиль"],
};

const SEPARATOR = /(\s*,\s*)/;

/** Translates a stored name or comma-separated topic list; unknown text is returned as is. */
export function translateContent(lang: Lang, text: string): string {
  if (lang === "uz" || !text) return text;
  const index = lang === "en" ? 0 : 1;
  const whole = CONTENT[text];
  if (whole) return whole[index];
  // "Mexanika, optika" -> translate each topic, keep the separators.
  return text
    .split(SEPARATOR)
    .map((part) => (SEPARATOR.test(part) ? part : (CONTENT[part.trim()]?.[index] ?? part)))
    .join("");
}
