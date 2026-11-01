"use client";

import { useState } from "react";
import { CalculatorPanel } from "./CalculatorPanel";
import { GraphingCalculatorBody } from "./GraphingCalculator";
import { ScientificCalculator } from "./ScientificCalculator";

type Tab = "scientific" | "graph";

/**
 * The exam calculator window. Both tabs stay mounted (the inactive one is
 * just hidden) so switching tabs, minimising, closing and reopening, or
 * moving between questions never loses history or typed functions.
 *
 * `mode` comes from the server (`CurrentModuleOut.calculator`); the graph tab
 * exists only when the server granted "graphing".
 */
export function CalculatorTool({
  open,
  mode,
  onClose,
}: {
  open: boolean;
  mode: "basic" | "graphing";
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("scientific");
  const tabs: { id: Tab; label: string }[] =
    mode === "graphing"
      ? [
          { id: "scientific", label: "Ilmiy" },
          { id: "graph", label: "Grafik" },
        ]
      : [{ id: "scientific", label: "Ilmiy" }];

  return (
    <CalculatorPanel
      open={open}
      variant="navy"
      title="Kalkulyator"
      onClose={onClose}
      initialWidth={mode === "graphing" ? 640 : 340}
      initialHeight={mode === "graphing" ? 500 : undefined}
      resizable={mode === "graphing"}
    >
      <div className="flex h-full min-h-0 flex-col">
        {tabs.length > 1 && (
          <div className="flex shrink-0 gap-1 border-b border-[#2a3f7a] bg-[#071130] px-2 pt-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-pressed={tab === t.id}
                className={`rounded-t-lg px-3 py-1.5 text-sm font-semibold ${
                  tab === t.id
                    ? "bg-[#0b1736] text-[#fbc84e]"
                    : "text-[#8fa3d6] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto" style={{ display: tab === "scientific" ? undefined : "none" }}>
          <ScientificCalculator active={open && tab === "scientific"} />
        </div>
        {mode === "graphing" && (
          <div
            className="h-[60vh] min-h-0 bg-white text-gray-900 md:h-auto md:flex-1"
            style={{ display: tab === "graph" ? undefined : "none" }}
          >
            <GraphingCalculatorBody />
          </div>
        )}
      </div>
    </CalculatorPanel>
  );
}
