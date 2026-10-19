import uuid
from datetime import datetime, timezone

import pytest

from app.core.database import AsyncSessionLocal
from app.models.attempt import Answer, Attempt, ModuleSession
from app.models.test import Module, Question, Test
from app.models.user import User
from app.worker import jobs
from app.worker.queue import enqueue


async def _seed_question_with_answers(correct_times_ms: list, wrong_times_ms: list):
    async with AsyncSessionLocal() as db:
        test = Test(name=f"Worker test {uuid.uuid4().hex[:6]}", status="draft")
        db.add(test)
        await db.flush()

        module = Module(test_id=test.id, section="math", stage=1, difficulty="base", duration_seconds=600)
        db.add(module)
        await db.flush()

        question = Question(
            module_id=module.id, order=1, type="mcq",
            prompt="2+2=?", options={"A": "3", "B": "4", "C": "5", "D": "6"}, answer="B",
        )
        db.add(question)
        await db.flush()

        user = User(name="Median Tester")
        db.add(user)
        await db.flush()

        attempt = Attempt(user_id=user.id, test_id=test.id)
        db.add(attempt)
        await db.flush()

        for i, ms in enumerate(correct_times_ms + wrong_times_ms):
            session = ModuleSession(
                attempt_id=attempt.id, module_id=module.id,
                deadline=datetime.now(timezone.utc),
            )
            db.add(session)
            await db.flush()
            is_correct = i < len(correct_times_ms)
            db.add(
                Answer(
                    module_session_id=session.id, question_id=question.id,
                    value="B" if is_correct else "A", time_spent_ms=ms,
                )
            )
        await db.commit()
        return question.id


@pytest.mark.asyncio
async def test_recompute_median_times_only_counts_correct_answers_above_min_samples():
    correct = [10_000 + i * 1_000 for i in range(25)]  # 25 samples, >= MEDIAN_MIN_SAMPLES
    wrong = [999_000, 999_500]  # should never factor into the median
    question_id = await _seed_question_with_answers(correct, wrong)

    updated = await jobs.recompute_median_times({})
    assert updated >= 1

    async with AsyncSessionLocal() as db:
        question = await db.get(Question, question_id)
        assert question.median_time_ms is not None
        assert question.median_time_ms == sorted(correct)[len(correct) // 2]
        assert question.median_time_ms < 999_000


@pytest.mark.asyncio
async def test_recompute_median_times_skips_questions_below_min_samples():
    question_id = await _seed_question_with_answers([10_000, 11_000, 12_000], [])

    await jobs.recompute_median_times({})

    async with AsyncSessionLocal() as db:
        question = await db.get(Question, question_id)
        assert question.median_time_ms is None  # fewer than MEDIAN_MIN_SAMPLES


@pytest.mark.asyncio
async def test_generate_explanation_job_sets_text():
    async with AsyncSessionLocal() as db:
        test = Test(name=f"Explain test {uuid.uuid4().hex[:6]}", status="draft")
        db.add(test)
        await db.flush()
        module = Module(test_id=test.id, section="rw", stage=1, difficulty="base", duration_seconds=600)
        db.add(module)
        await db.flush()
        question = Question(
            module_id=module.id, order=1, type="mcq",
            prompt="Sample?", options={"A": "x", "B": "y", "C": "z", "D": "w"}, answer="A",
        )
        db.add(question)
        await db.commit()
        question_id = question.id

    ok = await jobs.generate_explanation({}, question_id)
    assert ok is True

    async with AsyncSessionLocal() as db:
        question = await db.get(Question, question_id)
        assert question.explanation_uz
        assert "A" in question.explanation_uz


@pytest.mark.asyncio
async def test_enqueue_falls_back_to_inline_without_redis():
    """No Redis server runs in this test environment, so `enqueue` must
    fall back to running the job function directly instead of dropping
    it (see app/worker/queue.py's module docstring)."""
    async with AsyncSessionLocal() as db:
        test = Test(name=f"Enqueue test {uuid.uuid4().hex[:6]}", status="draft")
        db.add(test)
        await db.flush()
        module = Module(test_id=test.id, section="rw", stage=1, difficulty="base", duration_seconds=600)
        db.add(module)
        await db.flush()
        question = Question(
            module_id=module.id, order=1, type="mcq",
            prompt="Enqueue sample?", options={"A": "x", "B": "y", "C": "z", "D": "w"}, answer="C",
        )
        db.add(question)
        await db.commit()
        question_id = question.id

    await enqueue("generate_explanation", question_id)

    async with AsyncSessionLocal() as db:
        question = await db.get(Question, question_id)
        assert question.explanation_uz  # ran even with no queue backend available
