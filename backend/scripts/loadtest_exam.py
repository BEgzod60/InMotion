"""Exam-day load test for the Education module (Phase E).

Simulates N students sitting one centre test at the same time against a RUNNING
API: every student starts the attempt, autosaves answers on an interval, then
submits. Prints per-endpoint latency percentiles and the error count.

    cd backend
    .venv/bin/python -m scripts.loadtest_exam --base http://127.0.0.1:8000 --students 100 --duration 120

It seeds its own throwaway centre (rows are named "LOADTEST ...") by writing to
the database in DATABASE_URL, so point both the API and this script at a
STAGING database, never production. Run it from a machine other than the API
host, otherwise the generator steals CPU from what it measures.

What the numbers mean: they describe THIS deployment (hardware, worker count,
database) under THIS script's traffic shape. They are not a capacity claim
until the same run has been repeated on the real production sizing.
"""

import argparse
import asyncio
import random
import time
import uuid
from collections import defaultdict

import httpx

from app.core.database import AsyncSessionLocal
from app.core.security import create_access_token
from app.models.user import User

API = "/api/v1"


async def _user(name: str, role: str = "student") -> tuple[str, dict]:
    async with AsyncSessionLocal() as db:
        u = User(name=name, email=f"loadtest-{uuid.uuid4().hex[:12]}@example.invalid", role=role)
        db.add(u)
        await db.commit()
        return u.id, {"Authorization": f"Bearer {create_access_token(u.id, expires_minutes=240)}"}


async def seed(c: httpx.AsyncClient, n: int, n_questions: int):
    _, admin_h = await _user("LOADTEST admin", role="admin")
    _, owner_h = await _user("LOADTEST owner")
    r = await c.post(f"{API}/education/applications", json={"name": f"LOADTEST {uuid.uuid4().hex[:6]}", "description": "load"}, headers=owner_h)
    r.raise_for_status()
    r = await c.post(f"{API}/admin/education/applications/{r.json()['id']}/approve", headers=admin_h)
    r.raise_for_status()
    cid = r.json()["id"]

    questions = [
        {"prompt": f"Q{i}?", "options": {"A": "1", "B": "2", "C": "3", "D": "4"}, "answer": "B"}
        for i in range(n_questions)
    ]
    r = await c.post(
        f"{API}/education/centers/{cid}/tests",
        json={"title": "LOADTEST mock", "duration_minutes": 60, "questions": questions},
        headers=owner_h,
    )
    r.raise_for_status()
    ct = r.json()["id"]
    (await c.post(f"{API}/education/centers/{cid}/tests/{ct}/publish", headers=owner_h)).raise_for_status()

    students = [await _user(f"LOADTEST student {i}") for i in range(n)]
    for i in range(0, n, 200):  # invitations accept at most 200 ids per call
        chunk = students[i : i + 200]
        r = await c.post(f"{API}/education/centers/{cid}/invitations", json={"user_ids": [u for u, _ in chunk]}, headers=owner_h)
        r.raise_for_status()
    # accept: each student accepts their own pending invitation
    for _uid, h in students:
        inv = (await c.get(f"{API}/education/invitations/me", headers=h)).json()
        for item in inv if isinstance(inv, list) else inv.get("items", []):
            (await c.post(f"{API}/education/invitations/{item['id']}/accept", headers=h)).raise_for_status()
    (await c.post(f"{API}/education/centers/{cid}/tests/{ct}/assignments", json={"target_type": "center"}, headers=owner_h)).raise_for_status()
    return ct, [h for _, h in students]


class Stats:
    def __init__(self):
        self.lat = defaultdict(list)
        self.err = defaultdict(int)

    async def timed(self, label, coro):
        t = time.perf_counter()
        try:
            r = await coro
            ok = r.status_code < 400
        except httpx.HTTPError:
            ok = False
        self.lat[label].append((time.perf_counter() - t) * 1000)
        if not ok:
            self.err[label] += 1
        return r if ok else None

    def report(self):
        print(f"\n{'endpoint':<10}{'count':>8}{'errors':>8}{'p50 ms':>9}{'p95 ms':>9}{'p99 ms':>9}{'max ms':>9}")
        for label, xs in sorted(self.lat.items()):
            xs.sort()
            p50, p95, p99 = (xs[min(len(xs) - 1, int(len(xs) * p))] for p in (0.5, 0.95, 0.99))
            print(f"{label:<10}{len(xs):>8}{self.err[label]:>8}{p50:>9.0f}{p95:>9.0f}{p99:>9.0f}{xs[-1]:>9.0f}")
        total = sum(len(v) for v in self.lat.values())
        errs = sum(self.err.values())
        print(f"\ntotal requests {total}, errors {errs} ({100 * errs / max(total, 1):.2f}%)")


async def student(c, stats: Stats, ct: str, h: dict, duration: float, save_every: float):
    await asyncio.sleep(random.uniform(0, 5))  # students do not click in the same millisecond
    run = await stats.timed("start", c.post(f"{API}/education/tests/{ct}/start", headers=h))
    if run is None:
        return
    run = run.json()
    qids = [q["id"] for q in run["questions"]]
    answers: dict[str, str] = {}
    end = time.monotonic() + duration
    while time.monotonic() < end:
        await asyncio.sleep(save_every * random.uniform(0.7, 1.3))
        answers[random.choice(qids)] = random.choice("ABCD")
        await stats.timed("autosave", c.put(f"{API}/education/attempts/{run['id']}/answers", json={"answers": answers}, headers=h))
    await stats.timed("submit", c.post(f"{API}/education/attempts/{run['id']}/submit", headers=h))


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8000")
    ap.add_argument("--students", type=int, default=50)
    ap.add_argument("--questions", type=int, default=40)
    ap.add_argument("--duration", type=float, default=60, help="seconds each student keeps working")
    ap.add_argument("--save-every", type=float, default=10, help="seconds between autosaves")
    args = ap.parse_args()

    limits = httpx.Limits(max_connections=args.students * 2, max_keepalive_connections=args.students)
    async with httpx.AsyncClient(base_url=args.base, timeout=30, limits=limits) as c:
        print(f"seeding {args.students} students ...")
        ct, headers = await seed(c, args.students, args.questions)
        stats = Stats()
        print(f"running {args.students} concurrent students for ~{args.duration:.0f}s ...")
        t0 = time.monotonic()
        await asyncio.gather(*(student(c, stats, ct, h, args.duration, args.save_every) for h in headers))
        print(f"wall time {time.monotonic() - t0:.1f}s")
        stats.report()
    print("Read the p95/p99 columns. Repeat on production sizing before claiming capacity.")


if __name__ == "__main__":
    asyncio.run(main())
