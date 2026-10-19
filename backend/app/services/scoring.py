"""Converts raw correct-answer counts into a 200-800 section score.

MVP placeholder: linear interpolation, with the "hard" second-module path
mapped to a higher band than "easy" — matches tech-spec section "Ball
hisoblash". Replace with the pilot-calibrated table once real SAT scores
are collected (see tech spec: "Real IRT keyingi bosqich").
"""

MIN_SCORE = 200
MAX_SCORE = 800

BAND_BY_DIFFICULTY = {
    "hard": (400, MAX_SCORE),
    "easy": (MIN_SCORE, 650),
    "base": (MIN_SCORE, MAX_SCORE),
}


def section_score(second_module_difficulty: str, total_correct: int, total_questions: int) -> int:
    low, high = BAND_BY_DIFFICULTY.get(second_module_difficulty, BAND_BY_DIFFICULTY["base"])
    ratio = max(0.0, min(1.0, total_correct / total_questions)) if total_questions else 0.0
    score = round(low + ratio * (high - low))
    # Round to nearest 10, matching how SAT scores are reported.
    return round(score / 10) * 10
