"use client";

import { useState } from "react";
import { Timer } from "./Timer";

export type ToolName = "calculator" | "reference" | "highlights" | "lineReader";

const SECTION_LABEL: Record<string, string> = { rw: "Reading & Writing", math: "Math" };

export function TopBar({
  section,
  stage,
  remainingMs,
  activeTools,
  onToggleTool,
  onShowDirections,
  fontStep,
  onFontStep,
}: {
  section: string;
  stage: number;
  remainingMs: number | null;
  activeTools: Record<ToolName, boolean>;
  onToggleTool: (tool: ToolName) => void;
  onShowDirections: () => void;
  fontStep: number;
  onFontStep: (step: number) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const isMath = section === "math";

  const toolButtons: { name: ToolName; label: string; show: boolean }[] = [
    { name: "highlights", label: "Highlights & Notes", show: !isMath },
    { name: "calculator", label: "Kalkulyator", show: isMath },
    { name: "reference", label: "Reference", show: isMath },
  ];

  return (
    <header className="relative z-20 flex h-12 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-3 md:h-14 md:px-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="truncate text-sm font-medium md:text-base">
          <span className="hidden sm:inline">{SECTION_LABEL[section] ?? section}</span>
          <span className="sm:hidden">{isMath ? "Math" : "R&W"}</span>
          <span className="text-gray-400"> · {stage}-modul</span>
        </span>
        <button
          onClick={onShowDirections}
          className="hidden rounded px-2 py-1 text-sm text-brand hover:bg-brand/5 sm:block"
        >
          Directions
        </button>
      </div>

      <div className="relative flex items-center">
        <Timer remainingMs={remainingMs} />
      </div>

      <div className="flex items-center gap-1">
        {toolButtons
          .filter((t) => t.show)
          .map((tool) => (
            <button
              key={tool.name}
              onClick={() => onToggleTool(tool.name)}
              className={`hidden rounded px-2 py-1 text-sm md:block ${
                activeTools[tool.name]
                  ? "bg-brand text-white"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              {tool.label}
            </button>
          ))}

        <div className="relative">
          <button
            onClick={() => setMoreOpen((o) => !o)}
            aria-label="Ko'proq"
            className="rounded px-2 py-1 text-lg leading-none text-gray-700 hover:bg-gray-100"
          >
            ⋯
          </button>
          {moreOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMoreOpen(false)} />
              <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                <button
                  onClick={() => {
                    onShowDirections();
                    setMoreOpen(false);
                  }}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50 sm:hidden"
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
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50 md:hidden"
                    >
                      {tool.label}
                    </button>
                  ))}
                <button
                  onClick={() => {
                    onToggleTool("lineReader");
                    setMoreOpen(false);
                  }}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                >
                  Line Reader {activeTools.lineReader ? "(yoqilgan)" : ""}
                </button>
                <div className="my-1 border-t border-gray-100" />
                <div className="px-3 py-2">
                  <div className="mb-1 text-xs text-gray-500">Shrift o&apos;lchami</div>
                  <div className="flex gap-1">
                    {[0, 1, 2].map((step) => (
                      <button
                        key={step}
                        onClick={() => onFontStep(step)}
                        className={`flex-1 rounded border px-2 py-1 text-sm ${
                          fontStep === step
                            ? "border-brand bg-brand text-white"
                            : "border-gray-300 text-gray-700"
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
      </div>
    </header>
  );
}
