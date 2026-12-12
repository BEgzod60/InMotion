"""Notification text in the reader's language for channels the browser does not
render (Telegram). Mirrors frontend/components/education/noticeText.ts.

Uzbek is the language the text is stored in, so it (and any row without
`params`, e.g. old rows or user-written announcements) is returned as stored."""

from typing import Optional

_EN = {
    "center_approved": ("Your study center was approved", "{center} is now active in InMotion Education. You can open the dashboard."),
    "exam_announced": ("New exam: {title}", "{center} announced an exam.\n\nStarts: {start}\nDuration: {minutes} min"),
    "exam_cancelled": ("Exam cancelled: {title}", "The exam was cancelled by the center."),
    "invitation_accepted": ("{name} accepted the invitation", "Joined {center}."),
    "test_assigned": ("New test: {title}", "{center} assigned you the test {title}.\n\nQuestions: {questions}\nDuration: {minutes} min"),
    "exam_starting_soon": ("Exam starting soon: {title}", "The exam {title} starts at {time}."),
    "payment_success": ("The {plan} subscription is active", "Payment received. The subscription is valid until {date}."),
    "payment_refunded": ("Payment refunded", "The payment for the {plan} subscription was refunded."),
    "guardian_request": ("A parent wants to link to you", "{guardian} would like to link to your account as your parent or guardian."),
    "guardian_active": ("Link confirmed", "You can now follow the progress of {student}."),
    "guardian_rejected": ("Link declined", "The link request was declined."),
    "guardian_revoked": ("Link ended", "{name} ended the parent link."),
    "guardian_confirm_needed": ("A parent is waiting for confirmation", "{guardian} joined as a parent of {student}. Please confirm or decline."),
    "guardian_linked": ("A parent was linked", "Your parent can now see your results. You can end this at any time."),
}
_RU = {
    "center_approved": ("Ваш учебный центр подтверждён", "{center} активирован в InMotion Education. Можно перейти в панель управления."),
    "exam_announced": ("Новый экзамен: {title}", "{center} объявил экзамен.\n\nНачало: {start}\nДлительность: {minutes} мин"),
    "exam_cancelled": ("Экзамен отменён: {title}", "Экзамен был отменён центром."),
    "invitation_accepted": ("{name} принял(а) приглашение", "Присоединился(ась) к центру {center}."),
    "test_assigned": ("Новый тест: {title}", "{center} назначил(а) вам тест {title}.\n\nВопросов: {questions}\nДлительность: {minutes} мин"),
    "exam_starting_soon": ("Скоро экзамен: {title}", "Экзамен {title} начнётся в {time}."),
    "payment_success": ("Подписка {plan} активирована", "Платёж получен. Подписка действует до {date}."),
    "payment_refunded": ("Платёж возвращён", "Платёж за подписку {plan} возвращён."),
    "guardian_request": ("Родитель хочет подключиться", "{guardian} хочет подключиться к вашему аккаунту как родитель или опекун."),
    "guardian_active": ("Связь подтверждена", "Теперь вы можете следить за успехами: {student}."),
    "guardian_rejected": ("Связь отклонена", "Запрос на связь был отклонён."),
    "guardian_revoked": ("Связь завершена", "{name} завершил(а) родительскую связь."),
    "guardian_confirm_needed": ("Родитель ждёт подтверждения", "{guardian} присоединился(ась) как родитель ученика {student}. Подтвердите или отклоните."),
    "guardian_linked": ("Родитель подключён", "Ваш родитель теперь видит ваши результаты. Вы можете отключить его в любой момент."),
}
_TABLES = {"en": _EN, "ru": _RU}

_REJECT = {
    "en": ("Your study center application was rejected", "Reason: {note}", "Your application was not accepted.", "\n\nYou can correct the details and apply again."),
    "ru": ("Заявка на учебный центр отклонена", "Причина: {note}", "Ваша заявка не принята.", "\n\nВы можете исправить данные и подать заявку снова."),
}
_INVITE = {
    "en": ("{center} invited you", "{center} invited you as a teacher.", "{center} invited you to the group {group}.", "{center} invited you to join the center.",
           "\n\nThe test {test} has been assigned to you.\n\nQuestions: {questions}\nDuration: {minutes} min", "\n\nDo you accept the invitation?"),
    "ru": ("{center} приглашает вас", "{center} приглашает вас в качестве преподавателя.", "{center} приглашает вас в группу {group}.", "{center} приглашает вас в свой центр.",
           "\n\nВам назначен тест {test}.\n\nВопросов: {questions}\nДлительность: {minutes} мин", "\n\nПринять приглашение?"),
}
_STAFF_INVITE = {
    "en": {"admin": "{center} invited you as a center admin.", "group_manager": "{center} invited you as a group manager."},
    "ru": {"admin": "{center} приглашает вас в качестве администратора.", "group_manager": "{center} приглашает вас в качестве менеджера групп."},
}
_RESULT = {
    "en": ("Result: {title}", "The test {title} is finished.", " Result: {percentage}%"),
    "ru": ("Результат: {title}", "Тест {title} завершён.", " Результат: {percentage}%"),
}
_FINISHED = {
    "en": ("Exam finished: {title}", "The exam {title} is finished.", " Your result: {percentage}%.", " You did not take part in the exam.",
           "Results are ready: {title}", "The exam is finished and the results were calculated automatically."),
    "ru": ("Экзамен завершён: {title}", "Экзамен {title} завершён.", " Ваш результат: {percentage}%.", " Вы не участвовали в экзамене.",
           "Результаты готовы: {title}", "Экзамен завершён, результаты подсчитаны автоматически."),
}


def render_notification(type: str, params: Optional[dict], lang: str, title: str, message: str) -> tuple[str, str]:
    """(title, message) for `lang`; falls back to the stored Uzbek text."""
    if not params or lang not in _TABLES:
        return title, message
    p = {k: ("" if v is None else v) for k, v in params.items()}
    if "name" in p and not p["name"]:
        p["name"] = {"en": "User", "ru": "Пользователь"}[lang]
    try:
        if type == "center_rejected":
            t, with_note, without_note, tail = _REJECT[lang]
            return t, (with_note.format(**p) if p.get("note") else without_note) + tail
        if type in ("center_invitation", "group_invitation"):
            t, teacher, group, center, test, ask = _INVITE[lang]
            role = p.get("role")
            head = (
                teacher if role == "teacher" else _STAFF_INVITE[lang][role] if role in _STAFF_INVITE[lang]
                else group if p.get("group") else center
            )
            return t.format(**p), head.format(**p) + (test.format(**p) if p.get("test") else "") + ask
        if type == "result_published":
            t, body, pct = _RESULT[lang]
            return t.format(**p), body.format(**p) + (pct.format(**p) if p.get("percentage") != "" else "")
        if type == "exam_finished":
            t, body, pct, missed, ready_t, ready_m = _FINISHED[lang]
            if p.get("kind") == "results_ready":
                return ready_t.format(**p), ready_m
            tail = pct.format(**p) if p.get("percentage") != "" else missed if p.get("missed") else ""
            return t.format(**p), body.format(**p) + tail
        entry = _TABLES[lang].get(type)
        if entry:
            return entry[0].format(**p), entry[1].format(**p)
    except (KeyError, IndexError):
        pass  # a template/params mismatch must never block delivery
    return title, message
