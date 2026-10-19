"""Demo question content for the seed script.

These are our own SAT-style practice items — not College Board material.
Counts are deliberately small (5 per module instead of the real 27/22) so a
demo walkthrough stays short; a production mock needs the full question
bank, loaded through the AI import pipeline.
"""

RW_QUESTIONS = [
    {
        "passage": (
            "Oykhon Yakubova's 2019 study of urban beekeeping in Tashkent found that rooftop "
            "hives produced 23 percent more honey than ground-level hives in the same "
            "neighborhoods. Yakubova attributes the difference not to temperature, as earlier "
            "researchers had assumed, but to the reduced pedestrian traffic at roof level, which "
            "allows foraging bees to leave and return along undisturbed flight paths."
        ),
        "prompt": "Which choice best states the main idea of the text?",
        "options": {
            "A": "Rooftop hives in Tashkent are warmer than ground-level hives.",
            "B": "Yakubova credits rooftop honey yields to calmer flight paths rather than heat.",
            "C": "Urban beekeeping produces less honey than rural beekeeping.",
            "D": "Earlier researchers had not studied beekeeping in Tashkent.",
        },
        "answer": "B",
        "domain": "information_and_ideas",
        "difficulty": 2,
        "explanation_uz": (
            "Matnda Yakubova farqni haroratga emas, balki tom darajasidagi kam piyoda harakati "
            "tufayli bezovta qilinmagan uchish yo'llariga bog'laydi — bu B variant. A varianti "
            "aynan rad etilgan taxmin, C va D esa matnda aytilmagan."
        ),
    },
    {
        "passage": (
            "The archaeologist Malika Juraeva has argued that the ceramic fragments found at the "
            "Afrasiab site were imported rather than locally produced. Her evidence is the clay's "
            "mineral composition, which does not match any deposit within 300 kilometers. Critics "
            "counter that ancient potters often transported raw clay over long distances, meaning "
            "the vessels themselves could still have been shaped on site."
        ),
        "prompt": (
            "Based on the text, how do the critics respond to Juraeva's conclusion?"
        ),
        "options": {
            "A": "They dispute her measurements of the clay's mineral composition.",
            "B": "They argue the fragments are more recent than she claims.",
            "C": "They suggest imported clay does not prove imported vessels.",
            "D": "They identify a nearby clay deposit she overlooked.",
        },
        "answer": "C",
        "domain": "information_and_ideas",
        "difficulty": 3,
        "explanation_uz": (
            "Tanqidchilar loyning kelib chiqishini emas, undan chiqarilgan xulosani "
            "shubha ostiga oladi: xom loy olib kelingan bo'lsa ham, idishlar joyida "
            "yasalgan bo'lishi mumkin — C. Ular o'lchovlarni (A) yoki sanani (B) "
            "rad etmaydi va yangi kon (D) ko'rsatmaydi."
        ),
    },
    {
        "passage": (
            "Although the novel was published to little notice in 1952, it ______ a devoted "
            "following decades later, when a paperback reissue placed it in university "
            "bookstores across the country."
        ),
        "prompt": "Which choice completes the text with the most logical and precise word?",
        "options": {
            "A": "acquired",
            "B": "relinquished",
            "C": "fabricated",
            "D": "tolerated",
        },
        "answer": "A",
        "domain": "craft_and_structure",
        "difficulty": 1,
        "explanation_uz": (
            "Kontekst: kitob avval e'tibordan chetda qolgan, keyin muxlislar orttirgan. "
            "\"Acquired\" (orttirdi) mantiqan mos. \"Relinquished\" — voz kechdi, "
            "\"fabricated\" — uydirdi, \"tolerated\" — chidadi, hech biri mos emas."
        ),
    },
    {
        "passage": (
            "Researchers tracking monarch butterfly migration noted a puzzling pattern: the "
            "insects that begin the northward journey are never the ones that complete it. "
            "______ the trip spans three to four generations, with each cohort flying only a "
            "segment of the route."
        ),
        "prompt": "Which choice completes the text with the most logical transition?",
        "options": {
            "A": "Nevertheless,",
            "B": "Instead,",
            "C": "For example,",
            "D": "In contrast,",
        },
        "answer": "B",
        "domain": "expression_of_ideas",
        "difficulty": 2,
        "explanation_uz": (
            "Ikkinchi gap birinchisidagi jumboqning o'rniga to'g'ri tushuntirishni beradi — "
            "\"Instead\" (buning o'rniga) mos. Qolgan bog'lovchilar qarama-qarshilik (A, D) "
            "yoki misol (C) kiritadi, bu yerda esa izoh berilmoqda."
        ),
    },
    {
        "passage": (
            "The committee reviewed three proposals for the new transit line. The first called "
            "for elevated track, the second for a tunnel, and the third for a surface route "
            "sharing existing streets. Cost estimates varied by a factor of five, with the "
            "tunnel the most expensive and the surface route the cheapest."
        ),
        "prompt": (
            "Which choice best describes the function of the second sentence in the text as a whole?"
        ),
        "options": {
            "A": "It evaluates which proposal the committee should select.",
            "B": "It identifies the specific content of the proposals just mentioned.",
            "C": "It questions the accuracy of the committee's cost estimates.",
            "D": "It explains why the committee was formed.",
        },
        "answer": "B",
        "domain": "craft_and_structure",
        "difficulty": 2,
        "explanation_uz": (
            "Ikkinchi gap birinchi gapda aytilgan uchta taklifning mazmunini sanab beradi — "
            "ya'ni tafsilot kiritadi (B). U baho bermaydi (A), xarajatni shubha ostiga "
            "olmaydi (C) va qo'mita sababini tushuntirmaydi (D)."
        ),
    },
]

MATH_QUESTIONS = [
    {
        # LaTeX between $...$ renders through KaTeX on the student side.
        "prompt": "If $3x + 5 = 20$, what is the value of $x$?",
        "options": {"A": "3", "B": "5", "C": "7", "D": "15"},
        "answer": "B",
        "type": "mcq",
        "domain": "algebra",
        "difficulty": 1,
        "explanation_uz": "$3x + 5 = 20 \\Rightarrow 3x = 15 \\Rightarrow x = 5$. To'g'ri javob B.",
    },
    {
        "prompt": (
            "What is the value of $x$ in the equation "
            "$$\\frac{x}{4} + \\frac{3}{2} = \\frac{11}{4}$$"
        ),
        "options": {"A": "1", "B": "3", "C": "5", "D": "7"},
        "answer": "C",
        "type": "mcq",
        "domain": "algebra",
        "difficulty": 2,
        "explanation_uz": (
            "Ikkala tomonni 4 ga ko'paytiring: $x + 6 = 11$, demak $x = 5$. To'g'ri javob C."
        ),
    },
    {
        "prompt": "If $f(x) = \\sqrt{x^2 + 9}$, what is $f(4)$?",
        "options": {},
        "answer": "5",
        "type": "spr",
        "domain": "advanced_math",
        "difficulty": 2,
        "explanation_uz": "$f(4) = \\sqrt{16 + 9} = \\sqrt{25} = 5$.",
    },
    {
        "prompt": (
            "A line passes through the points (2, 3) and (6, 11). What is the slope of the line?"
        ),
        "options": {"A": "1/2", "B": "2", "C": "4", "D": "8"},
        "answer": "B",
        "type": "mcq",
        "domain": "algebra",
        "difficulty": 2,
        "explanation_uz": (
            "Burchak koeffitsienti = (11 − 3) / (6 − 2) = 8 / 4 = 2. To'g'ri javob B."
        ),
    },
    {
        "prompt": (
            "A rectangle has a length of 8 centimeters and a width of 3 centimeters. "
            "What is the area of the rectangle, in square centimeters?"
        ),
        "options": {},
        "answer": "24",
        "type": "spr",
        "domain": "geometry",
        "difficulty": 1,
        "explanation_uz": "To'rtburchak yuzasi = uzunlik × kenglik = 8 × 3 = 24 sm².",
    },
    {
        "prompt": (
            "The function f is defined by f(x) = 2x² − 4x. What is the value of f(3)?"
        ),
        "options": {"A": "6", "B": "9", "C": "12", "D": "18"},
        "answer": "A",
        "type": "mcq",
        "domain": "advanced_math",
        "difficulty": 2,
        "explanation_uz": "f(3) = 2(9) − 4(3) = 18 − 12 = 6. To'g'ri javob A.",
    },
    {
        "prompt": (
            "In a class of 30 students, the ratio of students who study Spanish to students who "
            "do not is 2 to 3. How many students study Spanish?"
        ),
        "options": {},
        "answer": "12",
        "type": "spr",
        "domain": "problem_solving",
        "difficulty": 2,
        "explanation_uz": (
            "Nisbat 2:3 — jami 5 ulush. 30 ÷ 5 = 6, demak ispan tilini o'rganuvchilar "
            "2 × 6 = 12 ta."
        ),
    },
]
