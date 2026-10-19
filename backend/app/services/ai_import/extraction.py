"""Rule-based extraction (no AI) — tech spec: "regex bilan savol
raqamlari (1., Question 1), variantlar (A)-D)) va javob kaliti topiladi.
Toza formatlangan fayllarda savollarning katta qismi shu yerda tayyor
bo'ladi."

Recognizes a common, simple layout:

    12. Question text goes here, possibly spanning
    a second line as a short passage.
    A) first option
    B) second option
    C) third option
    D) fourth option
    Javob: B

SPR (student-produced response) questions are the same shape minus the
option lines, with a numeric/fraction answer.
"""

import re
from typing import Optional

QUESTION_START_RE = re.compile(r"^\s*(\d{1,3})[.)]\s+(.*)$")
OPTION_RE = re.compile(r"^\s*([A-Da-d])[.)]\s*(.+)$")
ANSWER_RE = re.compile(r"^\s*(?:Javob|Answer|Key)\s*[:\-]\s*(.+)$", re.IGNORECASE)


def split_blocks(lines: list[str]) -> list[dict]:
    """Groups lines into one block per detected question, keyed by the
    1-based line number where the question starts.
    """
    blocks: list[dict] = []
    current: Optional[dict] = None

    for idx, line in enumerate(lines, start=1):
        match = QUESTION_START_RE.match(line)
        if match:
            if current is not None:
                blocks.append(current)
            current = {"start_line": idx, "lines": [(idx, match.group(2).strip())]}
        elif current is not None:
            current["lines"].append((idx, line))

    if current is not None:
        blocks.append(current)
    return blocks


def extract_question(block: dict) -> dict:
    options: dict[str, str] = {}
    answer = ""
    prompt_lines: list[str] = []

    for _idx, line in block["lines"]:
        answer_match = ANSWER_RE.match(line)
        if answer_match:
            raw = answer_match.group(1).strip()
            answer = raw.upper() if len(raw) == 1 and raw.isalpha() else raw
            continue

        option_match = OPTION_RE.match(line)
        if option_match:
            options[option_match.group(1).upper()] = option_match.group(2).strip()
            continue

        prompt_lines.append(line)

    is_mcq = len(options) == 4 and set(options) == {"A", "B", "C", "D"}
    question_type = "mcq" if is_mcq else "spr"

    return {
        "order": block["start_line"],
        "source_lines": [idx for idx, _ in block["lines"]],
        "raw_text": "\n".join(line for _, line in block["lines"]),
        "type": question_type,
        "prompt": " ".join(p for p in prompt_lines if p).strip(),
        "passage": None,
        "options": options if is_mcq else {},
        "answer": answer,
        "source": "rule",
    }


def needs_ai_assist(draft: dict) -> bool:
    if draft["type"] == "mcq":
        return len(draft["options"]) != 4 or draft["answer"] not in {"A", "B", "C", "D"}
    return not draft["answer"]


def apply_ai_result(draft: dict, ai_result: dict) -> dict:
    """Merges an AI-assist response (tech spec's compact `{"s":[...],
    "o":[...],"a":"B","d":"alg","lv":2}` shape) back onto a draft the
    rule-based pass couldn't finish. The model never rewrites question
    text — it only points at line ranges, which the caller already has.
    """
    merged = dict(draft)
    if ai_result.get("a"):
        merged["answer"] = str(ai_result["a"]).strip().upper()
        if merged["answer"] not in {"A", "B", "C", "D"}:
            merged["answer"] = str(ai_result["a"]).strip()
            merged["type"] = "spr"
    if ai_result.get("d"):
        merged["domain"] = ai_result["d"]
    if ai_result.get("lv"):
        merged["difficulty"] = int(ai_result["lv"])
    merged["source"] = "ai"
    return merged
