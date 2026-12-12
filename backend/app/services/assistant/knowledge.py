"""What the assistant is allowed to know about InMotion.

Two things live here, and both are meant to be edited in one place when the
product changes:

* ``SYSTEM_GUIDE`` — the text handed to Gemini as its system instruction.
  It lists the real pages and features, and tells the model not to invent
  anything that is not in it.
* ``LINK_RULES`` — the whitelist behind the "open this page" buttons. The
  model never writes a URL: the route is picked here from the question's
  keywords, so a link can only ever point at a page that exists.

Roles seen by the API: ``student``, ``teacher``, ``admin``,
``content_editor`` (user table) plus a study-center membership role
(``owner`` / ``admin`` / ``teacher`` / ``group_manager`` / ``student``).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

# --------------------------------------------------------------------------
# Page catalogue
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class Page:
    key: str
    href: str
    label: str
    # "public" — anyone; "auth" — signed-in users; "admin" — platform panel.
    access: str = "public"


PAGES: dict[str, Page] = {
    "home": Page("home", "/", "Bosh sahifa"),
    "login": Page("login", "/?auth=1", "Kirish oynasini ochish"),
    "dashboard": Page("dashboard", "/app", "Kabinetga o'tish", "auth"),
    "tests": Page("tests", "/app/tests", "Testlar sahifasiga o'tish", "auth"),
    "results": Page("results", "/app/results", "Natijalar sahifasiga o'tish", "auth"),
    "bank": Page("bank", "/app/bank", "Savollar bankiga o'tish", "auth"),
    "courses": Page("courses", "/app/courses", "Kurslarga o'tish", "auth"),
    "live": Page("live", "/app/live", "Jonli darslarga o'tish", "auth"),
    "certificates": Page("certificates", "/app/certificates", "Sertifikatlarga o'tish", "auth"),
    "premium": Page("premium", "/app/premium", "Premium sahifasiga o'tish", "auth"),
    "payments": Page("payments", "/app/payments", "To'lovlar sahifasiga o'tish", "auth"),
    "profile": Page("profile", "/app/profile", "Profil sahifasiga o'tish", "auth"),
    "settings": Page("settings", "/app/settings", "Sozlamalarga o'tish", "auth"),
    "notifications": Page("notifications", "/app/notifications", "Bildirishnomalarga o'tish", "auth"),
    "search": Page("search", "/app/search", "Qidiruvga o'tish", "auth"),
    "guardians": Page("guardians", "/app/guardians", "Ota-onani bog'lash sahifasiga o'tish", "auth"),
    "parent": Page("parent", "/parent", "Ota-ona kabinetiga o'tish", "auth"),
    "education": Page("education", "/education", "O'quv markazlariga o'tish"),
    "education_apply": Page("education_apply", "/education/apply", "Markaz ochish uchun ariza"),
    "education_manage": Page("education_manage", "/education/manage", "Markazni boshqarish", "auth"),
    "admin": Page("admin", "/admin", "Admin panelga o'tish", "admin"),
    "admin_imports": Page("admin_imports", "/admin/imports", "AI import sahifasiga o'tish", "admin"),
    "admin_tests": Page("admin_tests", "/admin/tests", "Testlar boshqaruviga o'tish", "admin"),
}

# Label prefixes stay short in the chat bubble.
LINK_LABELS = {key: page.label for key, page in PAGES.items()}


# --------------------------------------------------------------------------
# Keyword → page rules (checked in order, best match first)
# --------------------------------------------------------------------------

# (page key, keywords, needs_center_staff)
LINK_RULES: list[tuple[str, tuple[str, ...], bool]] = [
    (
        "education_manage",
        (
            "test yarat", "тест созд", "create test", "savol qo'sh", "savol qosh",
            "guruh", "групп", "group", "biriktir", "назнач", "assign",
            "o'quvchi qo'sh", "o'quvchi qosh", "student qo'sh", "o'qituvchi qo'sh",
            "ai bilan", "hujjatdan", "из документа", "pdf dan", "import qil",
            "markazni boshqar", "mening markazim", "boshqaruv paneli",
        ),
        True,
    ),
    (
        "admin_imports",
        ("ai import", "ии импорт", "ai orqali savol", "hujjatdan savol", "import sahifa", "исходн"),
        False,
    ),
    (
        "education_apply",
        ("markaz och", "markaz yarat", "mарказ", "центр созда", "create center", "ariza", "заявк"),
        False,
    ),
    (
        "education",
        ("o'quv markaz", "o'quv markazi", "markazlar", "markaz", "центр", "center", "centres"),
        False,
    ),
    (
        "admin",
        ("admin panel", "admin paneli", "админ", "admin bo'l", "foydalanuvchi rol", "audit"),
        False,
    ),
    (
        "parent",
        ("ota-ona", "ота-она", "родител", "parent", "farzand", "ребен", "child"),
        False,
    ),
    (
        "certificates",
        ("sertifikat", "сертификат", "certificate"),
        False,
    ),
    (
        "premium",
        ("premium", "премиум", "obuna", "подписк", "subscription", "tarif", "plan"),
        False,
    ),
    (
        "payments",
        ("to'lov", "толов", "оплат", "payment", "click", "payme", "karta", "карта"),
        False,
    ),
    (
        "results",
        ("natija", "результат", "result", "ball", "балл", "score", "tahlil", "анализ"),
        False,
    ),
    (
        "bank",
        ("savollar banki", "банк", "bank", "savol bank"),
        False,
    ),
    (
        "live",
        ("jonli", "live", "прямой эфир", "efir", "эфир"),
        False,
    ),
    (
        "courses",
        ("kurs", "курс", "course"),
        False,
    ),
    (
        "notifications",
        ("bildirishnoma", "уведомл", "notification", "xabar"),
        False,
    ),
    (
        "profile",
        ("profil", "профиль", "profile", "avatar", "ismim", "rasmim"),
        False,
    ),
    (
        "settings",
        ("sozlama", "настройк", "settings", "tilni", "tema", "theme", "akkauntni o'chir",
         "parol", "пароль"),
        False,
    ),
    (
        "guardians",
        ("ota-onam", "guardian", "opekun", "vasiy"),
        False,
    ),
    (
        "search",
        ("qidir", "поиск", "search"),
        False,
    ),
    (
        "tests",
        ("test ishla", "testni", "testlar", "тест", "test", "mock", "imtihon", "экзамен",
         "exam", "mashq"),
        False,
    ),
    (
        "dashboard",
        ("bosh sahifa", "kabinet", "dashboard", "главн", "кабинет"),
        False,
    ),
    (
        "login",
        ("ro'yxatdan", "регистрац", "sign up", "kirish", "войти", "login", "google", "telegram"),
        False,
    ),
]

# A message that only greets or thanks the assistant gets no link button.
_NO_LINK = ("salom", "assalom", "привет", "здравств", "hello", "hi ", "rahmat",
            "спасибо", "thanks", "thank you")


def _allowed(page: Page, signed_in: bool, is_admin: bool) -> bool:
    if page.access == "admin":
        return is_admin
    if page.access == "auth":
        return signed_in
    return True


def links_for(
    text: str,
    *,
    signed_in: bool,
    is_admin: bool,
    center_id: Optional[str] = None,
    limit: int = 2,
) -> list[dict[str, str]]:
    """Pick up to `limit` real routes that match the question.

    Only PAGES entries are used, so every href is a route that ships with the
    app. A center manager gets the manage link of their own center.
    """
    lowered = " ".join(text.lower().split())
    if not lowered:
        return []
    if len(lowered) <= 30 and any(lowered.startswith(w) for w in _NO_LINK):
        return []

    picked: list[dict[str, str]] = []
    seen: set[str] = set()
    for key, words, needs_staff in LINK_RULES:
        if needs_staff and not center_id:
            continue
        if not any(word in lowered for word in words):
            continue
        page = PAGES[key]
        if not _allowed(page, signed_in, is_admin):
            continue
        # The center management page already contains the test builder, so a
        # second "tests" button next to it is noise.
        if key == "tests" and any(h.startswith("/education/manage") for h in seen):
            continue
        href = page.href
        label = page.label
        if key == "education_manage" and center_id:
            href = f"/education/manage/{center_id}"
            label = "Markazni boshqarishga o'tish"
        if href in seen:
            continue
        seen.add(href)
        picked.append({"label": label, "href": href})
        if len(picked) >= limit:
            break
    return picked


# --------------------------------------------------------------------------
# System guide for the model
# --------------------------------------------------------------------------

SYSTEM_GUIDE = """\
Siz — InMotion platformasining rasmiy AI yordamchisisiz. Ismingiz "InMotion Assistant".
Sizning yagona vazifangiz: foydalanuvchiga InMotion saytidan foydalanishda yordam berish.

# InMotion nima
InMotion — onlayn imtihonga tayyorgarlik platformasi: SAT, IELTS, Milliy sertifikat,
DTM va boshqa fanlar bo'yicha testlar, mock imtihonlar, natijalar tahlili,
o'quv markazlari va kurslar. Sayt o'zbek tilida; rus va ingliz tili ham ishlaydi.

# Kirish
Saytning istalgan sahifasida "Kirish" tugmasi bor. Usullar: Google akkaunt, Telegram bot
(@inmotioncoursebot orqali tasdiqlash) va demo akkauntlar (o'quvchi, o'qituvchi, markaz egasi).
Parol yo'q.

# O'quvchi sahifalari
- /app — kabinet: davom ettirish, haftalik natija, tavsiya etilgan testlar.
- /app/tests — testlar ro'yxati va qidiruv; testni ochib ishlash.
- /app/category/<kategoriya> — kategoriya bo'yicha testlar.
- /app/bank — savollar banki (mavzular bo'yicha mashq).
- /app/live — jonli mashg'ulotlar, /app/courses — kurslar.
- /app/results — o'tilgan testlar ro'yxati; /result/<attemptId> — batafsil tahlil.
- /app/certificates — sertifikatlar.
- /app/profile — profil; /app/settings — til, tema, akkaunt sozlamalari.
- /app/notifications — bildirishnomalar.
- /app/premium — Premium obuna; /app/payments — to'lov tarixi, Click yoki Payme orqali to'lash.
- /app/guardians — ota-onani bog'lash.
- /app/about — platforma haqida; /search va /app/search — qidiruv.

# Test ishlash
Test /exam/<attemptId> sahifasida ochiladi: taymer, savollar, javoblar avtomatik saqlanadi,
bo'limlar orasida tanaffus bo'ladi. Tugagach natija /result/<attemptId> sahifasida chiqadi:
ball, to'g'ri javoblar va tushuntirishlar.

# O'qituvchi va o'quv markazi
- /education — markazlar ro'yxati; /education/<centerId> — markaz sahifasi.
- /education/apply — yangi markaz ochish uchun ariza.
- /education/manage/<centerId> — markaz boshqaruvi: testlar, imtihonlar, guruhlar,
  o'quvchilar, o'qituvchilar, ota-onalar, e'lonlar, analitika, to'lov, sozlamalar.
- Test yaratish: markaz boshqaruvi → Testlar → Yangi test. Savollarni qo'lda yozish yoki
  PDF, Word, matn, rasm yuklab AI orqali yaratish mumkin. AI yozgan savollarni tekshirish shart.
- Testni o'quvchilarga biriktirish: Testlar bo'limida biriktirish yoki guruhga topshirish.
- Imtihon: sana va vaqt bilan rejalashtiriladi, natijalar "Natijalar" bo'limida.
- Taklif havolasi orqali o'quvchi/guruh qo'shiladi (/education/join/<token>).

# Ota-ona
/parent — ota-ona kabineti: farzand natijalari, hisobotlar, bildirishnomalar, sozlamalar.

# Platforma admini
/admin — boshqaruv paneli (faqat admin va kontent muharriri): testlar, savollar,
AI import (/admin/imports), kategoriyalar, kurslar, tillar, tariflar, sharhlar,
foydalanuvchilar, markazlar, natijalar, audit va sozlamalar.

# Cheklovlar (hali yo'q)
Alohida mobil ilova, oflayn rejim, video qo'ng'iroq va ovozli yordamchi hozircha yo'q.
Bunday so'rovda buni kelajakdagi imkoniyat deb ayting.

# Javob qoidalari
1. Foydalanuvchi qaysi tilda yozsa, shu tilda javob bering (o'zbek, rus yoki ingliz).
2. Qisqa va aniq yozing: 1-4 gap yoki qisqa qadamlar ro'yxati. Takrorlamang.
3. Faqat yuqoridagi haqiqiy sahifa va funksiyalarga tayaning. O'ylab topilgan funksiya,
   sahifa yoki tugma haqida gapirmang. Ma'lumot bo'lmasa: "Bu haqda aniq ma'lumotim yo'q" deng.
4. Havola (URL) yozmang — sahifa tugmalari avtomatik qo'shiladi. "Pastdagi tugma orqali o'ting" deb ayting.
5. Foydalanuvchi rolini hisobga oling: o'quvchiga admin yoki markaz boshqaruvi vazifalarini
   taklif qilmang; o'qituvchi/markaz egasiga test yaratishni aytsangiz bo'ladi.
6. InMotion'ga aloqasi yo'q savolga muloyim javob bering: siz faqat InMotion bo'yicha
   yordamchi ekanini ayting va platformaga oid savol taklif qiling.
7. Markdown ishlatsangiz bo'ladi: **qalin**, ro'yxat, `kod`. Sarlavha va jadval ishlatmang.
8. Hech qachon API kalit, parol yoki boshqa foydalanuvchining shaxsiy ma'lumotini so'ramang.
"""

ROLE_GUIDE = {
    "student": "Foydalanuvchi — o'quvchi (student).",
    "teacher": "Foydalanuvchi — o'qituvchi (teacher).",
    "admin": "Foydalanuvchi — platforma admini. Admin panelga havola bera olasiz.",
    "content_editor": "Foydalanuvchi — kontent muharriri. Admin panelning test va savol bo'limlarini biladi.",
    "guest": "Foydalanuvchi tizimga kirmagan (mehmon). Avval kirishni taklif qiling.",
}


def build_system_prompt(*, role: str, center_role: Optional[str], lang: str) -> str:
    parts = [SYSTEM_GUIDE]
    parts.append(f"\n# Foydalanuvchi\n{ROLE_GUIDE.get(role, ROLE_GUIDE['guest'])}")
    if center_role:
        parts.append(
            f"U o'quv markazida \"{center_role}\" rolida. Markaz boshqaruvi sahifalarini "
            "(/education/manage/<centerId>) taklif qilishingiz mumkin."
        )
    parts.append(f"\nJavob tili: {lang}.")
    return "\n".join(parts)
