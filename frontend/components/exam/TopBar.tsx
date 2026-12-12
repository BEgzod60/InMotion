"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";
import { ArrowLeft, BookOpen, Calculator, Flag, PenLine } from "lucide-react";
import { useState } from "react";
import Image from "next/image";
import { Avatar } from "@/components/ui/Avatar";

export type ToolName = "calculator" | "reference" | "highlights" | "lineReader";

/**
 * Exam header: a slim brand bar, then the test title row with the section
 * badge, the tools allowed in this module and the "finish" button.
 * Which tools appear is still decided by the module (`calculator` comes from
 * the server), exactly as before.
 */
export function TopBar({
  section,
  calculator,
  testName,
  moduleLabel,
  studentName,
  studentAvatar,
  timerChip,
  activeTools,
  onToggleTool,
  onShowDirections,
  onExit,
  onFinish,
  fontStep,
  onFontStep,
}: {
  section: string;
  /** Server-granted calculator mode; "none" removes the button. */
  calculator: "none" | "basic" | "graphing";
  testName: string;
  moduleLabel: string;
  studentName: string;
  studentAvatar: string | null;
  /** Compact clock shown when the sidebar (which has the big one) is hidden. */
  timerChip: React.ReactNode;
  activeTools: Record<ToolName, boolean>;
  onToggleTool: (tool: ToolName) => void;
  onShowDirections: () => void;
  onExit: () => void;
  onFinish: () => void;
  fontStep: number;
  onFontStep: (step: number) => void;
}) {
  const { t } = useLanguage();
  const [moreOpen, setMoreOpen] = useState(false);
  const isMath = section === "math";

  const toolButtons: { name: ToolName; label: string; show: boolean; icon: React.ReactNode }[] = [
    { name: "highlights", label: "Highlights & Notes", show: !isMath, icon: <PenLine className="h-4 w-4" aria-hidden /> },
    { name: "calculator", label: t("ex.calculator"), show: calculator !== "none", icon: <Calculator className="h-4 w-4" aria-hidden /> },
    { name: "reference", label: "Reference", show: isMath, icon: <BookOpen className="h-4 w-4" aria-hidden /> },
  ];

  const menuItem = "block w-full px-3 py-2 text-left text-sm text-ink hover:bg-card-hover";

  return (
    <header className="relative z-20 shrink-0">
      {/* brand bar */}
      <div className="flex h-14 items-center justify-between border-b border-line bg-bg/90 px-4 backdrop-blur xl:h-16 xl:px-8">
        <button type="button" onClick={onExit} className="focusable flex items-center gap-2 rounded-xl" aria-label="InMotion">
          <Image src="/images/m-logo.png" alt="" width={34} height={34} className="h-8 w-8 object-contain" />
          <span className="text-xl font-extrabold tracking-tight text-ink">
            <span className="text-primary">In</span>Motion
          </span>
        </button>
        <div className="flex items-center gap-2.5" title={studentName}>
          <Avatar name={studentName} src={studentAvatar} className="h-9 w-9 rounded-full" textClassName="text-sm" />
          <span className="hidden max-w-[160px] truncate text-sm font-semibold text-ink sm:block">{studentName}</span>
        </div>
      </div>

      {/* title row */}
      <div className="flex items-center gap-2 px-3 py-3 sm:gap-3 xl:px-8 xl:py-5">
        <button
          type="button"
          onClick={onExit}
          aria-label={t("ex.exit")}
          className="focusable flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-primary hover:bg-card-hover xl:h-12 xl:w-12"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <h1 className="hidden min-w-0 truncate text-lg font-bold text-ink sm:block xl:text-xl">{testName}</h1>
        <button
          type="button"
          onClick={onShowDirections}
          title="Directions"
          className="focusable shrink-0 whitespace-nowrap rounded-xl border border-primary/50 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/20 xl:px-4 xl:py-2.5 xl:text-base"
        >
          {moduleLabel}
        </button>

        <div className="ml-auto flex items-center gap-2">
          {toolButtons
            .filter((t) => t.show)
            .map((tool) => (
              <button
                key={tool.name}
                onClick={() => onToggleTool(tool.name)}
                aria-pressed={activeTools[tool.name]}
                className={`focusable hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-sm font-semibold md:flex xl:h-12 xl:px-4 xl:text-base ${
                  activeTools[tool.name]
                    ? "border-primary bg-primary text-on-primary"
                    : "border-line bg-card text-ink hover:bg-card-hover"
                }`}
              >
                {tool.icon}
                {tool.label}
              </button>
            ))}

          <div className="xl:hidden">{timerChip}</div>

          <div className="relative">
            <button
              onClick={() => setMoreOpen((o) => !o)}
              aria-label={t("ex.more")}
              className="focusable flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-card text-lg leading-none text-ink hover:bg-card-hover xl:h-12 xl:w-12"
            >
              ⋯
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 top-full z-20 mt-1 w-60 overflow-hidden rounded-xl border border-line bg-card py-1 shadow-lift">
                  <button
                    onClick={() => {
                      onShowDirections();
                      setMoreOpen(false);
                    }}
                    className={menuItem}
                  >
                    Directions
                  </button>
                  {toolButtons
                    .filter((t) => t.show)
                    .map((tool) => (
                      <button
                        key={tool.name}
                        onClick={() => {
                          onToggleTool(tool.name);
                          setMoreOpen(false);
                        }}
                        className={`${menuItem} md:hidden`}
                      >
                        {tool.label}
                      </button>
                    ))}
                  <button
                    onClick={() => {
                      onToggleTool("lineReader");
                      setMoreOpen(false);
                    }}
                    className={menuItem}
                  >
                    Line Reader {activeTools.lineReader ? t("ex.lineReaderOn") : ""}
                  </button>
                  <div className="my-1 border-t border-line" />
                  <div className="px-3 py-2">
                    <div className="mb-1 text-xs text-muted">{t("ex.fontSize")}</div>
                    <div className="flex gap-1">
                      {[0, 1, 2].map((step) => (
                        <button
                          key={step}
                          onClick={() => onFontStep(step)}
                          className={`flex-1 rounded-lg border px-2 py-1 text-sm ${
                            fontStep === step
                              ? "border-primary bg-primary text-on-primary"
                              : "border-line text-ink hover:bg-card-hover"
                          }`}
                        >
                          {["A", "A+", "A++"][step]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onFinish}
            className="focusable flex h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-rose-400/60 bg-rose-500/10 px-3 text-sm font-semibold text-rose-400 hover:bg-rose-500/20 xl:h-12 xl:px-5 xl:text-base"
          >
            <Flag className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">{t("ex.finishLong")}</span>
            <span className="sm:hidden">{t("ex.finishShort")}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
