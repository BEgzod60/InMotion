"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { api, ApiError, AttemptListItem, UserOut } from "@/lib/studentApi";
import { useExam } from "@/lib/useExam";
import { useServerTimer } from "@/lib/useServerTimer";
import { initMiniApp, lockForExam } from "@/lib/telegram";
import { TopBar, ToolName } from "@/components/exam/TopBar";
import { TimerChip, useTimerVisibility } from "@/components/exam/Timer";
import { QuestionSidebar } from "@/components/exam/QuestionSidebar";
import { InfoSidebar } from "@/components/exam/InfoSidebar";
import { PassagePane } from "@/components/exam/PassagePane";
import { QuestionPane } from "@/components/exam/QuestionPane";
import { BottomBar } from "@/components/exam/BottomBar";
import { QuestionNavigator } from "@/components/exam/QuestionNavigator";
import { CheckYourWork } from "@/components/exam/CheckYourWork";
import { BreakScreen } from "@/components/exam/BreakScreen";
import { DirectionsModal } from "@/components/exam/DirectionsModal";
import { ReferenceSheet } from "@/components/exam/tools/ReferenceSheet";
import { LoadingScreen } from "@/components/ui/LoadingScreen";
import { LineReader } from "@/components/exam/tools/LineReader";

// mathjs plus the plotting engine is ~100kB — keep it out of the exam's
// initial bundle and fetch it only when a student opens the calculator.
const CalculatorTool = dynamic(
  () => import("@/components/exam/tools/CalculatorTool").then((m) => m.CalculatorTool),
  { ssr: false }
);

type Phase = "loading" | "exam" | "review" | "break" | "switching" | "error";

const FONT_CLASS = ["text-base", "text-lg", "text-xl"];
const SECTION_LABEL: Record<string, string> = { rw: "Reading & Writing", math: "Math" };

export default function ExamPage() {
  const { t } = useLanguage();
  const params = useParams<{ attemptId: string }>();
  const attemptId = params.attemptId;
  const router = useRouter();

  const exam = useExam(attemptId);
  const remainingMs = useServerTimer(
    exam.data?.module_session.deadline,
    exam.data?.server_now
  );

  const timerVis = useTimerVisibility(remainingMs);

  const [phase, setPhase] = useState<Phase>("loading");
  const [fatal, setFatal] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("");
  const [studentAvatar, setStudentAvatar] = useState<string | null>(null);
  const [testName, setTestName] = useState("Test");
  const centerRef = useRef<HTMLDivElement>(null);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [eliminatorOn, setEliminatorOn] = useState(false);
  const [fontStep, setFontStep] = useState(0);
  const [mobileTab, setMobileTab] = useState<"passage" | "question">("question");
  const [splitPercent, setSplitPercent] = useState(50);
  const [submitting, setSubmitting] = useState(false);
  // Once opened the calculator stays mounted (hidden when closed), so its
  // history and expressions survive closing and moving between questions.
  const [calculatorUsed, setCalculatorUsed] = useState(false);
  const [tools, setTools] = useState<Record<ToolName, boolean>>({
    calculator: false,
    reference: false,
    highlights: false,
    lineReader: false,
  });

  // Keyed by module-session id so one expired module can't trigger repeated
  // submits, and a freshly started module is still allowed to auto-submit.
  const autoSubmitted = useRef<string | null>(null);
  const splitDragging = useRef(false);

  useEffect(() => {
    initMiniApp();
    api<UserOut>("/users/me")
      .then((u) => {
        setStudentName(u.name ?? "Talaba");
        setStudentAvatar(u.avatar_url);
      })
      .catch(() => undefined);
  }, []);

  // The module payload carries no test title; the attempt list does.
  useEffect(() => {
    api<AttemptListItem[]>("/attempts")
      .then((list) => {
        const found = list.find((a) => a.id === attemptId);
        if (found?.test_name) setTestName(found.test_name);
      })
      .catch(() => undefined);
  }, [attemptId]);

  // Telegram mini app: block accidental swipe-to-close while a module is open.
  useEffect(() => {
    if (phase !== "exam" && phase !== "review") return;
    return lockForExam(() => {
      if (window.confirm(t("ex.confirmExit"))) {
        router.push("/app");
      }
    });
  }, [phase, router]);

  /** A 409 from /current means the attempt is between modules or finished. */
  const resolveIdleAttempt = useCallback(async () => {
    try {
      const attempts = await api<AttemptListItem[]>("/attempts");
      const attempt = attempts.find((a) => a.id === attemptId);
      if (!attempt) {
        setFatal("Urinish topilmadi");
        setPhase("error");
        return;
      }
      if (attempt.status === "completed") {
        router.replace(`/result/${attemptId}`);
        return;
      }

      // Try starting next module or completing if no more modules
      try {
        await api(`/attempts/${attemptId}/start-next-module`, { method: "POST" });
        await exam.reload();
        setPhase("exam");
        return;
      } catch (err) {
        if (err instanceof ApiError) {
          if (
            err.message.includes("yakunlangan") ||
            err.message.includes("allaqachon") ||
            err.status === 409
          ) {
            router.replace(`/result/${attemptId}`);
            return;
          }
          if (
            err.status === 404 ||
            err.message.includes("mavjud emas") ||
            err.message.includes("modullar yo'q")
          ) {
            setFatal(err.message || "Ushbu testda savollar mavjud emas");
            setPhase("error");
            return;
          }
        }
      }

      setPhase("break");
    } catch (e) {
      setFatal(e instanceof ApiError ? e.message : t("ex.error"));
      setPhase("error");
    }
  }, [attemptId, exam, router, t]);

  useEffect(() => {
    if (exam.loading) return;
    if (exam.error) {
      void resolveIdleAttempt();
      return;
    }
    if (exam.data) {
      setPhase((p) => (p === "review" ? "review" : "exam"));
    }
  }, [exam.data, exam.error, exam.loading, resolveIdleAttempt]);

  const handleSubmitModule = useCallback(async () => {
    setSubmitting(true);
    try {
      const result = await exam.submitModule();
      setNavigatorOpen(false);
      setTools({ calculator: false, reference: false, highlights: false, lineReader: false });
      setCalculatorUsed(false); // a new module starts with a fresh calculator

      if (result.attempt_status === "completed") {
        router.replace(`/result/${attemptId}`);
        return;
      }
      if (result.awaiting_break) {
        setPhase("break");
        return;
      }
      // Next module was auto-started (adaptive pick) — tech spec's loading screen.
      setPhase("switching");
      await exam.reload();
      setPhase("exam");
    } catch (e) {
      setFatal(e instanceof ApiError ? e.message : "Topshirib bo'lmadi");
    } finally {
      setSubmitting(false);
    }
  }, [attemptId, exam, router]);

  // Time's up: the module submits itself, from wherever the student is.
  useEffect(() => {
    const sessionId = exam.data?.module_session.id;
    if (remainingMs !== 0 || !sessionId) return;
    if (phase !== "exam" && phase !== "review") return;
    if (autoSubmitted.current === sessionId) return;
    autoSubmitted.current = sessionId;
    void handleSubmitModule();
  }, [exam.data?.module_session.id, handleSubmitModule, phase, remainingMs]);

  // Keyboard shortcuts (desktop convenience, flagged as ours in the spec).
  useEffect(() => {
    if (phase !== "exam") return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") exam.goTo(exam.index - 1);
      if (e.key === "ArrowRight") exam.goTo(exam.index + 1);
      const letter = e.key.toUpperCase();
      if (["A", "B", "C", "D"].includes(letter) && exam.current?.type === "mcq") {
        if (exam.answer.eliminated?.includes(letter)) return;
        exam.update(exam.current.id, {
          value: exam.answer.value === letter ? null : letter,
        });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [exam, phase]);

  // Desktop split divider
  useEffect(() => {
    function onMove(e: MouseEvent) {
      if (!splitDragging.current) return;
      const rect = centerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const percent = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.max(25, Math.min(75, percent)));
    }
    function onUp() {
      splitDragging.current = false;
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  function toggleTool(tool: ToolName) {
    if (tool === "calculator") setCalculatorUsed(true);
    setTools((t) => ({ ...t, [tool]: !t[tool] }));
  }

  async function startNextModule() {
    setSubmitting(true);
    try {
      await api(`/attempts/${attemptId}/start-next-module`, { method: "POST" });
      setPhase("switching");
      await exam.reload();
      setPhase("exam");
    } catch (e) {
      if (e instanceof ApiError) {
        if (
          e.message.includes("yakunlangan") ||
          e.message.includes("allaqachon") ||
          e.status === 409
        ) {
          router.replace(`/result/${attemptId}`);
          return;
        }
        if (
          e.status === 404 ||
          e.message.includes("mavjud emas") ||
          e.message.includes("modullar yo'q")
        ) {
          setFatal(e.message || "Ushbu testda savollar mavjud emas");
          setPhase("error");
          return;
        }
      }
      setFatal(e instanceof ApiError ? e.message : t("ex.startFail"));
      setPhase("error");
    } finally {
      setSubmitting(false);
    }
  }

  if (phase === "loading") {
    return <LoadingScreen detail={t("load.test")} />;
  }

  if (phase === "error") {
    const isNoTest =
      fatal?.includes("mavjud emas") ||
      fatal?.includes("modullar yo'q") ||
      fatal?.includes("savollar yo'q") ||
      fatal?.includes("topilmadi");
    return (
      <CenterMessage
        title={isNoTest ? "Testlar mavjud emas" : t("ex.error")}
        detail={fatal ?? undefined}
      >
        <button
          onClick={() => router.push("/app/tests")}
          className="rounded-xl bg-primary px-6 py-2.5 font-bold text-on-primary shadow-md transition hover:bg-primary-soft active:scale-95"
        >
          Testlar ro&apos;yxatiga qaytish
        </button>
      </CenterMessage>
    );
  }

  if (phase === "break") {
    return (
      <div className="h-screen">
        <BreakScreen onContinue={startNextModule} starting={submitting} />
      </div>
    );
  }

  if (phase === "switching") {
    return (
      <LoadingScreen
        title={t("ex.nextModule")}
        detail={t("ex.nextModuleHint")}
      />
    );
  }

  const data = exam.data;
  if (!data || !exam.current) {
    return <CenterMessage title={t("ex.moduleNotFound")} />;
  }

  const sectionLabel = SECTION_LABEL[data.section] ?? data.section;
  const hasPassage = Boolean(exam.current.passage);
  const isLastQuestion = exam.index === exam.questions.length - 1;
  const isMath = data.section === "math";
  const answeredCount = exam.questions.filter((q) => Boolean(exam.answers[q.id]?.value)).length;
  const totalMs = Math.max(
    0,
    new Date(data.module_session.deadline).getTime() - new Date(data.module_session.started_at).getTime()
  );

  function confirmExit() {
    if (window.confirm(t("ex.confirmExit"))) router.push("/app");
  }

  return (
    <div className={`flex h-screen flex-col bg-bg text-ink ${FONT_CLASS[fontStep]}`}>
      <TopBar
        section={data.section}
        calculator={data.calculator}
        testName={testName}
        moduleLabel={`${isMath ? "Math" : "R&W"} - Module ${data.stage}`}
        studentName={studentName || "Talaba"}
        studentAvatar={studentAvatar}
        timerChip={<TimerChip remainingMs={remainingMs} vis={timerVis} />}
        activeTools={tools}
        onToggleTool={toggleTool}
        onShowDirections={() => setDirectionsOpen(true)}
        onExit={confirmExit}
        onFinish={() => setPhase("review")}
        fontStep={fontStep}
        onFontStep={setFontStep}
      />

      {exam.offline && (
        <div className="bg-amber-400/20 px-3 py-1 text-center text-xs text-amber-300">
          {t("ex.offline")}
        </div>
      )}

      {phase === "review" ? (
        <main className="min-h-0 flex-1 overflow-hidden">
          <CheckYourWork
            questions={exam.questions}
            answers={exam.answers}
            sectionLabel={`${sectionLabel} · ${data.stage}-modul`}
            submitting={submitting}
            onJump={(i) => {
              exam.goTo(i);
              setPhase("exam");
            }}
            onSubmit={handleSubmitModule}
          />
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 gap-5 px-3 pb-3 xl:px-8 xl:pb-6">
          <aside className="hidden w-[300px] shrink-0 overflow-y-auto xl:block">
            <QuestionSidebar
              questions={exam.questions}
              answers={exam.answers}
              currentIndex={exam.index}
              currentMarked={Boolean(exam.answer.marked)}
              onJump={exam.goTo}
              onToggleMark={() => exam.update(exam.current!.id, { marked: !exam.answer.marked })}
              fontStep={fontStep}
              onFontStep={setFontStep}
              lineReaderOn={tools.lineReader}
              onToggleLineReader={() => toggleTool("lineReader")}
            />
          </aside>

          <div ref={centerRef} className="flex min-w-0 flex-1 flex-col">
            {hasPassage && (
              <div className="mb-2 flex rounded-xl border border-line bg-card p-1 md:hidden">
                {(["passage", "question"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setMobileTab(tab)}
                    className={`flex-1 rounded-lg py-2 text-sm font-semibold ${
                      mobileTab === tab ? "bg-primary text-on-primary" : "text-muted"
                    }`}
                  >
                    {tab === "passage" ? "Matn" : "Savol"}
                  </button>
                ))}
              </div>
            )}

            <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-line bg-surface">
              {hasPassage && (
                <>
                  <section
                    className={`min-w-0 bg-card text-ink md:basis-[var(--split)] ${
                      mobileTab === "passage" ? "block w-full" : "hidden"
                    } md:block`}
                    // Inline styles can't be media-queried, so the split width
                    // travels as a CSS variable that only the md+ class applies.
                    style={{ "--split": `${splitPercent}%` } as React.CSSProperties}
                  >
                    <PassagePane
                      passage={exam.current.passage ?? ""}
                      highlights={exam.answer.highlights ?? []}
                      highlightingEnabled={tools.highlights}
                      images={exam.current.images}
                      onChange={(highlights) =>
                        exam.update(exam.current!.id, { highlights })
                      }
                    />
                  </section>
                  <div
                    onMouseDown={() => {
                      splitDragging.current = true;
                    }}
                    className="hidden w-1.5 cursor-col-resize bg-line hover:bg-primary md:block"
                    aria-label={t("ex.resize")}
                  />
                </>
              )}

              <section
                className={`min-w-0 flex-1 ${
                  hasPassage && mobileTab === "question" ? "block" : hasPassage ? "hidden" : "block"
                } md:block`}
              >
                <QuestionPane
                  question={exam.current}
                  number={exam.index + 1}
                  total={exam.questions.length}
                  answer={exam.answer}
                  eliminatorOn={eliminatorOn}
                  onToggleEliminator={() => setEliminatorOn((v) => !v)}
                  onChange={(patch) => exam.update(exam.current!.id, patch)}
                />
              </section>
            </div>

            <BottomBar
              index={exam.index}
              total={exam.questions.length}
              onOpenNavigator={() => setNavigatorOpen(true)}
              onBack={() => exam.goTo(exam.index - 1)}
              onNext={() => {
                if (isLastQuestion) setPhase("review");
                else exam.goTo(exam.index + 1);
              }}
              nextLabel={isLastQuestion ? "Tekshirish" : "Keyingi"}
            />
          </div>

          <aside className="hidden w-[300px] shrink-0 overflow-y-auto xl:block">
            <InfoSidebar
              remainingMs={remainingMs}
              totalMs={totalMs}
              vis={timerVis}
              subject={isMath ? "Mathematics" : "Reading & Writing"}
              moduleName={`Module ${data.stage}`}
              questionCount={exam.questions.length}
              questionType={exam.current.type === "spr" ? "Student-produced response" : "Multiple Choice"}
              answeredCount={answeredCount}
            />
          </aside>
        </main>
      )}

      {navigatorOpen && (
        <QuestionNavigator
          questions={exam.questions}
          answers={exam.answers}
          currentIndex={exam.index}
          onJump={exam.goTo}
          onClose={() => setNavigatorOpen(false)}
          onReview={() => setPhase("review")}
        />
      )}
      {directionsOpen && (
        <DirectionsModal section={data.section} onClose={() => setDirectionsOpen(false)} />
      )}
      {data.calculator !== "none" && calculatorUsed && (
        <CalculatorTool
          key={data.module_session.id}
          open={tools.calculator}
          mode={data.calculator === "graphing" ? "graphing" : "basic"}
          onClose={() => toggleTool("calculator")}
        />
      )}
      {tools.reference && <ReferenceSheet onClose={() => toggleTool("reference")} />}
      {tools.lineReader && <LineReader onClose={() => toggleTool("lineReader")} />}
    </div>
  );
}

function CenterMessage({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      {detail && <p className="max-w-sm text-sm text-gray-600">{detail}</p>}
      {children}
    </div>
  );
}
