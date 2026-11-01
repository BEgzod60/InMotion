"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { api, ApiError, AttemptListItem, UserOut } from "@/lib/studentApi";
import { useExam } from "@/lib/useExam";
import { useServerTimer } from "@/lib/useServerTimer";
import { initMiniApp, lockForExam } from "@/lib/telegram";
import { TopBar, ToolName } from "@/components/exam/TopBar";
import { PassagePane } from "@/components/exam/PassagePane";
import { QuestionPane } from "@/components/exam/QuestionPane";
import { BottomBar } from "@/components/exam/BottomBar";
import { QuestionNavigator } from "@/components/exam/QuestionNavigator";
import { CheckYourWork } from "@/components/exam/CheckYourWork";
import { BreakScreen } from "@/components/exam/BreakScreen";
import { DirectionsModal } from "@/components/exam/DirectionsModal";
import { ReferenceSheet } from "@/components/exam/tools/ReferenceSheet";
import { LineReader } from "@/components/exam/tools/LineReader";

// mathjs plus the plotting engine is ~100kB — keep it out of the exam's
// initial bundle and fetch it only when a student opens the calculator.
const GraphingCalculator = dynamic(
  () => import("@/components/exam/tools/GraphingCalculator").then((m) => m.GraphingCalculator),
  { ssr: false }
);

type Phase = "loading" | "exam" | "review" | "break" | "switching" | "error";

const FONT_CLASS = ["text-base", "text-lg", "text-xl"];
const SECTION_LABEL: Record<string, string> = { rw: "Reading & Writing", math: "Math" };

export default function ExamPage() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params.attemptId;
  const router = useRouter();

  const exam = useExam(attemptId);
  const remainingMs = useServerTimer(
    exam.data?.module_session.deadline,
    exam.data?.server_now
  );

  const [phase, setPhase] = useState<Phase>("loading");
  const [fatal, setFatal] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("");
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [eliminatorOn, setEliminatorOn] = useState(false);
  const [fontStep, setFontStep] = useState(0);
  const [mobileTab, setMobileTab] = useState<"passage" | "question">("question");
  const [splitPercent, setSplitPercent] = useState(50);
  const [submitting, setSubmitting] = useState(false);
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
      .then((u) => setStudentName(u.name ?? "Talaba"))
      .catch(() => undefined);
  }, []);

  // Telegram mini app: block accidental swipe-to-close while a module is open.
  useEffect(() => {
    if (phase !== "exam" && phase !== "review") return;
    return lockForExam(() => {
      if (window.confirm("Testdan chiqmoqchimisiz? Javoblaringiz saqlanadi.")) {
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
      setPhase("break");
    } catch (e) {
      setFatal(e instanceof ApiError ? e.message : "Xatolik");
      setPhase("error");
    }
  }, [attemptId, router]);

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
      const percent = (e.clientX / window.innerWidth) * 100;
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
      setFatal(e instanceof ApiError ? e.message : "Boshlab bo'lmadi");
    } finally {
      setSubmitting(false);
    }
  }

  if (phase === "loading") {
    return <CenterMessage title="Yuklanmoqda..." />;
  }

  if (phase === "error") {
    return (
      <CenterMessage title="Xatolik" detail={fatal ?? undefined}>
        <button onClick={() => router.push("/app")} className="rounded bg-brand px-4 py-2 text-white">
          Kabinetga qaytish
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
      <CenterMessage
        title="Keyingi modul tayyorlanmoqda"
        detail="Birinchi modul natijangizga qarab mos qiyinlikdagi modul tanlanmoqda..."
      />
    );
  }

  const data = exam.data;
  if (!data || !exam.current) {
    return <CenterMessage title="Modul topilmadi" />;
  }

  const sectionLabel = SECTION_LABEL[data.section] ?? data.section;
  const hasPassage = Boolean(exam.current.passage);
  const isLastQuestion = exam.index === exam.questions.length - 1;

  return (
    <div className={`flex h-screen flex-col bg-white ${FONT_CLASS[fontStep]}`}>
      <TopBar
        section={data.section}
        stage={data.stage}
        remainingMs={remainingMs}
        activeTools={tools}
        onToggleTool={toggleTool}
        onShowDirections={() => setDirectionsOpen(true)}
        fontStep={fontStep}
        onFontStep={setFontStep}
      />

      {exam.offline && (
        <div className="bg-amber-100 px-3 py-1 text-center text-xs text-amber-900">
          Internet uzilgan — javoblaringiz qurilmada saqlanmoqda va aloqa tiklanganda yuboriladi.
        </div>
      )}

      {phase === "review" ? (
        <main className="flex-1 overflow-hidden">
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
        <>
          {hasPassage && (
            <div className="flex border-b border-gray-200 md:hidden">
              {(["passage", "question"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setMobileTab(tab)}
                  className={`flex-1 py-2 text-sm font-medium ${
                    mobileTab === tab
                      ? "border-b-2 border-brand text-brand"
                      : "text-gray-500"
                  }`}
                >
                  {tab === "passage" ? "Matn" : "Savol"}
                </button>
              ))}
            </div>
          )}

          <main className="flex min-h-0 flex-1">
            {hasPassage && (
              <>
                <section
                  className={`min-w-0 border-r border-gray-200 md:basis-[var(--split)] ${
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
                  className="hidden w-1 cursor-col-resize bg-gray-200 hover:bg-brand md:block"
                  aria-label="Kengliklarni o'zgartirish"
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
                answer={exam.answer}
                eliminatorOn={eliminatorOn}
                onToggleEliminator={() => setEliminatorOn((v) => !v)}
                onChange={(patch) => exam.update(exam.current!.id, patch)}
              />
            </section>
          </main>
        </>
      )}

      {phase !== "review" && (
        <BottomBar
          studentName={studentName}
          index={exam.index}
          total={exam.questions.length}
          onOpenNavigator={() => setNavigatorOpen(true)}
          onBack={() => exam.goTo(exam.index - 1)}
          onNext={() => {
            if (isLastQuestion) setPhase("review");
            else exam.goTo(exam.index + 1);
          }}
          nextLabel={isLastQuestion ? "Check your work" : "Next"}
        />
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
      {tools.calculator && <GraphingCalculator onClose={() => toggleTool("calculator")} />}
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
